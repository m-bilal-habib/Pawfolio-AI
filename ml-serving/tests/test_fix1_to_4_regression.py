"""Regression suite for Fixes 2, 3, and 4 (async queue/non-blocking health, Whisper biasing, sparse JSON SOAP + drug/allergy matching)."""
from __future__ import annotations

import json
import threading
import time
import types
from pathlib import Path

from conftest import FakeMLProvider
from config import ServingConfig
from providers import (
    MLProvider,
    VET_OBJECTIVE_PARAMS,
    _apply_deterministic_vitals_and_bounds,
    _chunk_audio_silence_aware,
    _dedupe_boundary_overlap,
    _needs_bilingual_normalization,
    _vet_hydrated_story,
)
from vet_glossary import (
    VET_APPROVED_VACCINES,
    VET_DRUG_CATALOG,
    build_whisper_initial_prompt,
    canonicalize_vaccines,
    clean_asr_transcript,
    normalize_vet_asr_text,
    resolve_drug_name,
)


def test_whisper_initial_prompts_stay_under_48_en_and_0_ur():
    from transformers import WhisperProcessor

    cfg_serving = ServingConfig()
    processor = WhisperProcessor.from_pretrained(str(cfg_serving.asr_adapter_dir))
    en_prompt = build_whisper_initial_prompt("en")
    for term in ("Semintra", "Cerenia", "Revolution Plus", "Simplicef", "FVRCP", "DHPP", "Rabies"):
        assert term.lower() in en_prompt.lower()
    en_ids = processor.get_prompt_ids(en_prompt, return_tensors="pt")
    assert len(en_ids) <= 48, f"EN prompt too long: {len(en_ids)}"
    for key in ("ur", "ur-en", "auto", "ur-script"):
        assert build_whisper_initial_prompt(key) == ""


def test_whisper_ur_and_en_prompt_plus_max_new_tokens_never_exceeds_448():
    import numpy as np
    from transformers import (
        GenerationConfig,
        WhisperConfig,
        WhisperForConditionalGeneration,
        WhisperProcessor,
    )

    cfg_serving = ServingConfig()
    processor = WhisperProcessor.from_pretrained(str(cfg_serving.asr_adapter_dir))
    tiny_cfg = WhisperConfig(
        vocab_size=processor.tokenizer.vocab_size + 500,
        num_mel_bins=80,
        encoder_layers=1,
        decoder_layers=1,
        encoder_attention_heads=1,
        decoder_attention_heads=1,
        d_model=16,
        encoder_ffn_dim=16,
        decoder_ffn_dim=16,
        max_target_positions=448,
    )
    tiny_model = WhisperForConditionalGeneration(tiny_cfg)
    tiny_model.generation_config = GenerationConfig.from_pretrained(
        cfg_serving.asr_base_model, local_files_only=True
    )
    tiny_model.generation_config.forced_decoder_ids = None
    dummy_audio = np.zeros(16000, dtype=np.float32)
    feats = processor.feature_extractor(
        dummy_audio, sampling_rate=16000, return_attention_mask=True, return_tensors="pt"
    )
    for lang_key, lang_whisper, task in (
        ("ur", "urdu", "translate"),
        ("ur-en", "urdu", "translate"),
        ("en", "english", "transcribe"),
        ("auto", None, "translate"),
    ):
        prompt_text = build_whisper_initial_prompt(lang_key)
        prompt_cap = 48 if lang_key == "en" else 0
        pids = processor.get_prompt_ids(prompt_text, return_tensors="pt") if prompt_text and prompt_cap > 0 else None
        if pids is not None and len(pids) > prompt_cap:
            pids = pids[:prompt_cap]
        plen = len(pids) if pids is not None else 0
        eff_max = min(cfg_serving.asr_max_new_tokens, max(1, 448 - plen - 8))
        assert plen + 8 + eff_max <= 448
        gen_kwargs = {
            "input_features": feats.input_features,
            "attention_mask": feats.attention_mask,
            "task": task,
            "condition_on_prev_tokens": False,
            "max_new_tokens": eff_max,
        }
        if pids is not None:
            gen_kwargs["prompt_ids"] = pids
        if lang_whisper is not None:
            gen_kwargs["language"] = lang_whisper
        out = tiny_model.generate(**gen_kwargs)
        assert out.shape[0] == 1


def test_silence_aware_chunking_and_overlap_dedup_and_safety_guards():
    import numpy as np

    sr = 16000
    # 45s synthetic signal with a 1s clean pause at 21.0s-22.0s
    sig = 0.2 * np.ones(45 * sr, dtype=np.float32)
    sig[21 * sr : 22 * sr] = 0.0
    chunks = _chunk_audio_silence_aware(sig, sr)
    assert len(chunks) == 2
    s0, e0, mode0 = chunks[0]
    assert mode0 == "pause"
    assert 20 * sr <= e0 <= 23 * sr
    assert all((e - s) <= 28 * sr for s, e, _ in chunks)

    # Dense signal without silence -> overlap mode
    dense = 0.2 * np.ones(45 * sr, dtype=np.float32)
    dchunks = _chunk_audio_silence_aware(dense, sr)
    assert dchunks[0][2] == "overlap"
    assert dchunks[1][0] < dchunks[0][1]

    # Boundary word deduplication
    stitched = _dedupe_boundary_overlap(
        ["temperature was thirty eight point", "eight point four degrees celsius today"]
    )
    assert stitched == "temperature was thirty eight point four degrees celsius today"

    # Vaccine allowlist blocks Sulfonamides & deduplicates aliases
    vaccines = canonicalize_vaccines(["Sulfonamides", "FVRCP booster", "FVRCP", "rabies vaccine", "Penicillin"])
    assert vaccines == ["FVRCP", "Rabies"]

    # Physiological bounds + bilingual normalization detection
    assert _needs_bilingual_normalization("Milo ko ulti sirf ek dafa hui thi aur wazan 4.5 kg hai")
    obj = {p: "Not mentioned" for p in VET_OBJECTIVE_PARAMS}
    obj["Temperature"] = "8.6 °C"
    _apply_deterministic_vitals_and_bounds(obj, "Weight 4.5 kg heart rate 180 bpm resp rate 28 breaths/min", None)
    assert "[VERIFY AUDIO: out of physiological range]" in obj["Temperature"]
    assert obj["Weight"] == "4.5 kg"
    assert obj["Heart Rate"] == "180 bpm"
    assert obj["Respiratory Rate"] == "28 breaths/min"


def test_post_asr_normalizer_organ_rescue_and_species_vaccine_allergy_guards():
    raw_asr = (
        "Milo feline cat with nosia, bilateral air mites ham, blurred test, panel blurred, "
        "heart and lungs excretion clear no murmur, abdomen soft and non-painful, "
        "oral exam mild tarar, eyes clear, fvrcp and rabies ki vaccination, "
        "revolution plus tropical piped repeat after 30 days, Serenia 4 mg, Smintra 1 ml, "
        "sdma renal panel blood test, hydration status mild. dehydration is not good."
    )
    norm = normalize_vet_asr_text(raw_asr)
    assert "ear mites" in norm and "air mites" not in norm
    assert "blood test" in norm and "blurred test" not in norm
    assert "panel blood" in norm and "panel blurred" not in norm
    assert "nausea" in norm and "nosia" not in norm
    assert "tartar" in norm and "tarar" not in norm
    assert "heart and lungs auscultation" in norm
    assert "Cerenia" in norm and "Semintra" in norm
    assert "Revolution Plus topical pipette" in norm
    assert "FVRCP" in norm and "SDMA" in norm
    assert "bilateral ear mites ham" not in norm
    assert "[VERIFY HYDRATION:" in norm

    # Species-aware + transcript-grounded vaccine filter (blocks DHPP/Bordetella hallucinations on feline)
    assert canonicalize_vaccines(["DHPP", "Bordetella", "FVRCP", "Rabies"], transcript=norm) == ["FVRCP", "Rabies"]

    # Allergy filter + organ rescue + bleed strip + placeholder stripping
    noisy_json = json.dumps(
        {
            "subjective": {
                "clinical_summary": "Milo has nausea. Eyes clear. Oral exam mild tartar. Heart and lungs clear, no murmur. Abdomen soft and non-painful.",
                "duration": "not applicable (no duration)",
                "known_allergies": "air mites",
            },
            "objective": {"Weight": "4.5 kg"},
            "assessment": ["Feline CKD and DHPP booster due"],
            "plan": {
                "medications": [],
                "vaccines_administered": ["DHPP", "Bordetella"],
                "home_care": ["diet/home_instructions"],
                "follow_up": "none mentioned",
            },
        }
    )
    draft_text, sec, _, _ = _vet_hydrated_story(noisy_json, transcript=norm + " Weight 4.5 kg. recheck in 21 days.")
    assert "Known allergies" not in sec["subjective"]
    assert "Eyes clear" not in sec["subjective"]
    assert "no murmur" not in sec["subjective"].lower()
    assert sec["objective_map"]["Eyes"] != "Not mentioned"
    assert sec["objective_map"]["Oral/Dental"] != "Not mentioned"
    assert sec["objective_map"]["Cardiovascular"] != "Not mentioned"
    assert sec["objective_map"]["Gastrointestinal"] != "Not mentioned"
    assert "DHPP" not in draft_text and "Bordetella" not in draft_text
    assert "diet/home_instructions" not in draft_text and "none mentioned" not in draft_text
    assert "FVRCP" in sec["plan"] and "Rabies" in sec["plan"]
    assert "Revolution Plus" in sec["plan"] and "Cerenia" in sec["plan"] and "Semintra" in sec["plan"]
    assert "SDMA" in sec["plan"] and "21 days" in sec["plan"]

    # Fuzzy/phonetic Serenia/Smintra direct check
    assert resolve_drug_name("Serenia")["matched_canonical"] == "Cerenia (Maropitant)"
    assert resolve_drug_name("Smintra")["matched_canonical"] == "Semintra Oral Solution"


def test_clean_asr_transcript_normalizes_structure_only():
    raw = "  doctor:   he is eating well ,  no vomiting..  owner : good  "
    cleaned = clean_asr_transcript(raw)
    assert cleaned.startswith("Doctor: he is eating well, no vomiting.")
    assert "Owner" in cleaned or "owner" in cleaned


def test_sparse_json_soap_hydration_skips_explicitly_skipped_vitals_and_preserves_polarity():
    transcript = (
        "Owner says Bruno has no loss of appetite, is drinking normally, and has had no vomiting "
        "or diarrhea for 4 days. Known allergies: Beta-Lactam. Physical exam: skipped temperature today "
        "because he was anxious, heart rate 120 bpm, weight 18.4 kg, right ear canal shows serous discharge "
        "and is erythematous, mild gingivitis on oral exam. Prescribe Kef Podoxyme 100 mg once daily "
        "for 7 days and apply terebrizin ointment to left eye twice daily for 5 days."
    )
    sparse_json = json.dumps(
        {
            "subjective": {
                "clinical_summary": (
                    "Bruno presents with a 4-day history. Owner reports no loss of appetite, "
                    "normal water intake, and no vomiting or diarrhea."
                ),
                "appetite": "no loss of appetite (normal)",
                "water_intake": "drinking normally",
                "vomiting_diarrhea": "no vomiting or diarrhea",
                "duration": "4 days",
                "known_allergies": "Beta-Lactam",
            },
            "objective": {
                "Temperature": "101.5 F",  # should be dropped because vet explicitly skipped temperature
                "Heart Rate": "120 bpm",
                "Weight": "18.4 kg",
                "Ears": "right ear canal serous discharge, erythematous",
                "Oral/Dental": "mild gingivitis",
            },
            "assessment": ["Acute otitis externa and mild gingivitis."],
            "plan": {
                "medications": [
                    {
                        "spoken_name": "Kef Podoxyme",
                        "dose": "100 mg",
                        "route": "oral",
                        "frequency": "once daily",
                        "duration": "7 days",
                    },
                    {
                        "spoken_name": "terebrizin",
                        "dose": "1 ribbon",
                        "route": "left eye",
                        "frequency": "twice daily",
                        "duration": "5 days",
                    },
                ],
                "vaccines_administered": [],
                "diagnostics": [],
                "procedures": [],
                "home_care": [],
                "follow_up": "7 days",
            },
        }
    )
    draft_text, sections, unknown, drops = _vet_hydrated_story(sparse_json, transcript=transcript)
    obj = sections["objective_map"]
    assert list(obj.keys()) == list(VET_OBJECTIVE_PARAMS)
    assert obj["Temperature"] == "Not mentioned"
    assert obj["Heart Rate"] == "120 bpm"
    assert obj["Weight"] == "18.4 kg"
    assert "serous discharge" in obj["Ears"]
    assert "gingivitis" in obj["Oral/Dental"]
    assert "no loss of appetite" in sections["subjective"].lower()
    assert "no vomiting" in sections["subjective"].lower()
    assert "Pyridium" not in draft_text
    assert "Kef Podoxyme" in draft_text
    assert "terebrizin" in draft_text


    # Verify truncated end-of-budget JSON recovers cleanly without leaking JSON syntax
    truncated = (
        '{"subjective":{"clinical_summary":"Bruno has no vomiting."},'
        '"objective":{"Weight":"18.4 kg","Temperature":"101.5 F"},'
        '"assessment":["Otitis"],'
        '"plan":{"medications":[{"spoken_name":"Kef Podoxyme","dose":"100 mg"}],"home_care":["'
    )
    t_draft, t_sec, _, _ = _vet_hydrated_story(truncated, transcript=transcript)
    assert "{" not in t_draft and "}" not in t_draft
    assert t_sec["objective_map"]["Weight"] == "18.4 kg"
    assert t_sec["objective_map"]["Temperature"] == "Not mentioned"
    assert "Kef Podoxyme" in t_sec["plan"]


def test_two_stage_drug_and_allergy_resolver_tiers():
    # High confidence catalog + Beta-Lactam allergy cross-check
    cefpod = resolve_drug_name("cefpodoxime", ["Penicillin", "Beta-Lactam"])
    assert cefpod["tier"] == "high"
    assert cefpod["matched_canonical"] == "Simplicef (Cefpodoxime Proxetil)"
    assert cefpod["status"] == "MISMATCH"
    assert cefpod["blocks_confirmation"] is True

    # Medium confidence ("Needs Confirmation — Did you mean ...?")
    ter = resolve_drug_name("terebrizin", [])
    assert ter["tier"] == "medium"
    assert ter["status"] == "NEEDS_REVIEW"
    assert "Did you mean Terramycin Ophthalmic Ointment?" in (ter["prompt_text"] or "")
    assert ter["blocks_confirmation"] is True

    # Low confidence -> [UNVERIFIED DRUG: "<verbatim>"] with NO unrelated substitute
    unk = resolve_drug_name("mysterypotion99", [])
    assert unk["tier"] == "low"
    assert unk["status"] == "UNKNOWN"
    assert unk["display_label"] == '[UNVERIFIED DRUG: "mysterypotion99"]'
    assert unk["matched_canonical"] is None
    assert unk["blocks_confirmation"] is True


def test_draft_jobs_alias_routes_and_nonblocking_health(app, client, wav16k):
    gate = threading.Event()

    class SlowTranscribeProvider(FakeMLProvider):
        def transcribe(self, samples, sample_rate, audio_bytes=None, language="ur"):
            gate.wait(timeout=2.0)
            return super().transcribe(samples, sample_rate, audio_bytes=audio_bytes, language=language)

    app.state.container.ml = SlowTranscribeProvider()

    trans_res = {}

    def _run_transcribe():
        trans_res["resp"] = client.post(
            "/transcribe",
            files={"audio": ("clip.wav", wav16k, "audio/wav")},
            data={"language": "en"},
        )

    t = threading.Thread(target=_run_transcribe)
    t.start()
    time.sleep(0.05)

    t0 = time.perf_counter()
    h = client.get("/health")
    health_ms = (time.perf_counter() - t0) * 1000.0
    assert h.status_code == 200
    assert health_ms < 250.0  # non-blocking asyncio.to_thread leaves /health responsive

    gate.set()
    t.join(timeout=3.0)
    assert trans_res["resp"].status_code == 200

    # Test /draft-jobs aliases
    r = client.post("/draft-jobs", json={"transcript": "Leo weighs 24.5 kg."})
    assert r.status_code == 202
    jid = r.json()["job_id"]
    st = client.get(f"/draft-jobs/{jid}")
    assert st.status_code == 200
    assert "stage_label" in st.json()
