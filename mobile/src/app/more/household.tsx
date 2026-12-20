import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { Text } from '../../components/BrandText';
import { QRCode } from '../../components/QRCode';
import { SheetModal } from '../../components/SheetModal';
import { Btn, Card, Chip, ChipRow, EmptyState, Field, IconTile, Pill, Screen, ScreenHeader, SectionTitle, ToggleRow } from '../../components/ui';
import { diffDays, fmtShort, fromISO, startOfToday } from '../../dates';
import { showAlert, useToast } from '../../feedback';
import { Member, ShareLink, useData } from '../../store';
import { Palette, useStyles, useTheme } from '../../theme';

const EMOJIS = ['👩', '🧑', '👨', '🧒', '👵', '👴'];

export default function HouseholdScreen() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const toast = useToast();
  const { members, shareLinks, petById, revokeShareLink } = useData();
  const [editing, setEditing] = useState<Member | null>(null);
  const [adding, setAdding] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shown, setShown] = useState<ShareLink | null>(null);

  const active = shareLinks.filter((l) => !l.revoked && diffDays(fromISO(l.expiresISO), startOfToday()) >= 0);
  const old = shareLinks.filter((l) => !active.includes(l));

  const send = async (l: ShareLink) => {
    try { await Share.share({ message: `Pawfolio records for ${petById(l.petId)?.name}: ${l.url} (expires ${fmtShort(fromISO(l.expiresISO))})` }); } catch { toast('Could not open sharing'); }
  };

  return (
    <Screen header={<ScreenHeader title="Household" subtitle="Who cares for your pets" back right={<Btn label="Invite" icon="person-add-outline" small onPress={() => setAdding(true)} />} />}>
      <Card delay={0} style={{ paddingVertical: 6 }}>
        {members.map((m, i) => (
          <Card key={m.id} onPress={() => setEditing(m)} style={[styles.member, i < members.length - 1 && styles.divider]}>
            <IconTile emoji={m.emoji} />
            <View style={styles.flex}>
              <Text style={styles.name}>{m.name}</Text>
              <Text style={styles.sub}>{m.petIds.map((id) => petById(id)?.name).filter(Boolean).join(', ') || 'No pets'}{m.role !== 'Primary' ? ` · ${m.canLog ? 'can log doses' : 'view only'}` : ''}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 5 }}>
              <Pill tone={m.role === 'Primary' ? 'dark' : 'sand'} label={m.role === 'Primary' ? '★ Primary' : m.role} />
              {m.status === 'invited' && <Pill tone="terracotta" label="Invited" />}
            </View>
          </Card>
        ))}
      </Card>
      <Text style={styles.note}>One person is the Primary caregiver and can change settings and share records. Others can help log doses and routines.</Text>

      <SectionTitle title="Share with another vet" action={{ label: '+ New link', onPress: () => setSharing(true) }} />
      <Text style={styles.note}>Create a link that works for a short time. You can switch it off any time.</Text>
      {active.length === 0 ? (
        <Card tone="sand"><EmptyState emoji="🔗" title="No active links" text="Going to a different clinic? Share records for a few days." action={{ label: 'Create a link', onPress: () => setSharing(true) }} /></Card>
      ) : active.map((l) => (
        <Card key={l.id} style={{ gap: 12 }}>
          <View style={styles.row}>
            <IconTile emoji="🔗" />
            <View style={styles.flex}>
              <Text style={styles.name}>{l.label}</Text>
              <Text style={styles.sub}>{petById(l.petId)?.name} · {l.scope === 'verified' ? 'verified records only' : 'all records'}</Text>
              <Text style={styles.sub}>Expires {fmtShort(fromISO(l.expiresISO))} ({diffDays(fromISO(l.expiresISO), startOfToday())} days left)</Text>
            </View>
          </View>
          <View style={styles.row}>
            <Btn label="Show QR" icon="qr-code-outline" small variant="secondary" onPress={() => setShown(l)} style={styles.flex} />
            <Btn label="Send" icon="share-outline" small variant="secondary" onPress={() => send(l)} style={styles.flex} />
            <Btn label="Turn off" small variant="danger" onPress={() => showAlert('Turn off this link?', 'The other clinic will no longer be able to open it.', [{ text: 'Keep', style: 'cancel' }, { text: 'Turn off', style: 'destructive', onPress: () => { revokeShareLink(l.id); toast('Link turned off'); } }])} style={styles.flex} />
          </View>
        </Card>
      ))}
      {old.length > 0 && <Text style={styles.note}>{old.length} expired or turned-off link{old.length > 1 ? 's' : ''}: {old.map((l) => l.label).join(', ')}</Text>}

      <MemberSheet visible={adding} onClose={() => setAdding(false)} />
      <MemberSheet visible={!!editing} member={editing ?? undefined} onClose={() => setEditing(null)} />
      <ShareSheet visible={sharing} onClose={() => setSharing(false)} onCreated={(l) => { setSharing(false); setShown(l); }} />
      <SheetModal visible={!!shown} title="Share link" onClose={() => setShown(null)}>
        {shown && (
          <View style={{ alignItems: 'center', gap: 14 }}>
            <QRCode value={shown.url} size={190} color={colors.text} />
            <Text style={styles.name}>{shown.label}</Text>
            <Text style={styles.link} selectable>{shown.url}</Text>
            <Text style={styles.note}>For {petById(shown.petId)?.name} · expires {fmtShort(fromISO(shown.expiresISO))}. Display only in this demo.</Text>
            <Btn label="Send link" icon="share-outline" onPress={() => send(shown)} />
          </View>
        )}
      </SheetModal>
    </Screen>
  );
}

function MemberSheet({ visible, member, onClose }: { visible: boolean; member?: Member; onClose: () => void }) {
  const styles = useStyles(makeStyles);
  const toast = useToast();
  const { pets, addMember, updateMember, removeMember, makePrimary } = useData();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'Family' | 'Caregiver'>('Family');
  const [petIds, setPetIds] = useState<string[]>([]);
  const [canLog, setCanLog] = useState(true);
  const [emoji, setEmoji] = useState('👩');
  const [key, setKey] = useState('');
  // load fields whenever the sheet opens for a different member
  const k = `${visible}-${member?.id ?? 'new'}`;
  if (k !== key) {
    setKey(k);
    if (visible) {
      setName(member?.name.replace(' (you)', '') ?? '');
      setEmail(member?.email ?? '');
      setRole(member?.role === 'Caregiver' ? 'Caregiver' : 'Family');
      setPetIds(member?.petIds ?? pets.map((p) => p.id));
      setCanLog(member?.canLog ?? true);
      setEmoji(member?.emoji ?? '👩');
    }
  }
  const isPrimary = member?.role === 'Primary';
  const valid = name.trim().length > 0 && (isPrimary || /\S+@\S+\.\S+/.test(email.trim()));
  const save = () => {
    if (member) {
      updateMember(member.id, { name: isPrimary ? member.name : name.trim(), email: email.trim(), role: isPrimary ? 'Primary' : role, petIds, canLog, emoji });
      toast('Saved ✓');
    } else {
      addMember({ name: name.trim(), email: email.trim(), role, petIds, canLog, emoji });
      toast(`Invite sent to ${email.trim()} ✓`);
    }
    onClose();
  };
  return (
    <SheetModal visible={visible} title={member ? 'Edit person' : 'Invite someone'} onClose={onClose} onConfirm={save} confirmDisabled={!valid}>
      <View style={{ gap: 18 }}>
        <ChipRow>{EMOJIS.map((e) => <Chip key={e} label="" emoji={e} active={emoji === e} onPress={() => setEmoji(e)} />)}</ChipRow>
        {!isPrimary && <Field label="Name" value={name} onChangeText={setName} required autoCapitalize="words" />}
        {!isPrimary && <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" required hint="They get an invite to join your household." />}
        {!isPrimary && (
          <View style={{ gap: 8 }}>
            <Text style={styles.label}>Role</Text>
            <ChipRow wrap>{(['Family', 'Caregiver'] as const).map((r) => <Chip key={r} label={r === 'Caregiver' ? 'Caregiver / sitter' : r} active={role === r} onPress={() => setRole(r)} />)}</ChipRow>
          </View>
        )}
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>Pets they can see</Text>
          <ChipRow wrap>{pets.map((p) => <Chip key={p.id} emoji={p.emoji} label={p.name} active={petIds.includes(p.id)} onPress={() => setPetIds((x) => (x.includes(p.id) ? x.filter((i) => i !== p.id) : [...x, p.id]))} />)}</ChipRow>
        </View>
        {!isPrimary && <ToggleRow title="Can log doses and routines" subtitle="Turn off for view-only" value={canLog} onValueChange={setCanLog} last />}
        {member && !isPrimary && (
          <>
            <Btn label="Make Primary caregiver" icon="star-outline" variant="secondary" onPress={() => showAlert('Make Primary?', `${member.name} becomes the Primary caregiver. You become Family.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Make Primary', onPress: () => { makePrimary(member.id); toast('Primary caregiver changed'); onClose(); } }])} />
            <Btn label="Remove from household" icon="person-remove-outline" variant="danger" onPress={() => showAlert('Remove this person?', `${member.name} will lose access.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => { removeMember(member.id); toast('Removed'); onClose(); } }])} />
          </>
        )}
      </View>
    </SheetModal>
  );
}

function ShareSheet({ visible, onClose, onCreated }: { visible: boolean; onClose: () => void; onCreated: (l: ShareLink) => void }) {
  const styles = useStyles(makeStyles);
  const { pets, activePetId, createShareLink } = useData();
  const [petId, setPetId] = useState(activePetId);
  const [label, setLabel] = useState('');
  const [days, setDays] = useState(3);
  const [scope, setScope] = useState<'verified' | 'all'>('verified');
  return (
    <SheetModal visible={visible} title="New share link" onClose={onClose} onConfirm={() => { onCreated(createShareLink({ petId, label: label.trim(), days, scope })); setLabel(''); }} confirmDisabled={!label.trim()}>
      <View style={{ gap: 18 }}>
        <Field label="Who is it for?" value={label} onChangeText={setLabel} placeholder="e.g. City Vet Clinic" required autoCapitalize="words" />
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>Which pet?</Text>
          <ChipRow wrap>{pets.map((p) => <Chip key={p.id} emoji={p.emoji} label={p.name} active={petId === p.id} onPress={() => setPetId(p.id)} />)}</ChipRow>
        </View>
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>Works for</Text>
          <ChipRow wrap>{[1, 3, 7].map((d) => <Chip key={d} label={d === 1 ? '1 day' : `${d} days`} active={days === d} onPress={() => setDays(d)} />)}</ChipRow>
        </View>
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>What they can see</Text>
          <ChipRow wrap>
            <Chip label="Verified records only" active={scope === 'verified'} onPress={() => setScope('verified')} />
            <Chip label="Everything" active={scope === 'all'} onPress={() => setScope('all')} />
          </ChipRow>
          <Text style={styles.note}>Records you added yourself are marked “not verified” for the other clinic.</Text>
        </View>
      </View>
    </SheetModal>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    member: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 0, paddingVertical: 12, backgroundColor: 'transparent', borderRadius: 0, shadowOpacity: 0, elevation: 0 },
    divider: { borderBottomWidth: 1, borderBottomColor: colors.line },
    name: { fontSize: 16.5, fontWeight: '800', color: colors.text },
    sub: { fontSize: 13, fontWeight: '600', color: colors.muted, marginTop: 2, lineHeight: 18 },
    note: { fontSize: 13, fontWeight: '600', color: colors.muted, lineHeight: 19 },
    label: { fontSize: 14.5, fontWeight: '800', color: colors.text },
    link: { fontSize: 13.5, fontWeight: '700', color: colors.tanInk, textAlign: 'center' },
  });
