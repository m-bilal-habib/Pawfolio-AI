import { Ionicons } from '@expo/vector-icons';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text, TextInput } from './BrandText';
import { FadeIn } from './FadeIn';
import { ModalScreen } from './ModalScreen';
import { PawPrints } from './PawPrints';
import { useRouter } from 'expo-router';
import { answerFromRecords, Cite, SUGGESTED_QUESTIONS } from '../records';
import { shadow } from '../pawfolio';
import { useData } from '../store';
import { Palette, useStyles, useTheme } from '../theme';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  at: string;
  cites?: Cite[];
  found?: boolean;
};

type SavedSession = {
  id: string;
  petName: string;
  petEmoji: string;
  title: string;
  when: string;
};

function nowTime() {
  const d = new Date();
  let h = d.getHours();
  const m = d.getMinutes();
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m < 10 ? '0' : ''}${m} ${ap}`;
}

// Floating 3D Hedgehog + Sparkles Hero Medallion
function PawHeroMascot() {
  const styles = useStyles(makeStyles);
  const float = useRef(new Animated.Value(0)).current;
  const sparkle = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    const sparkleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(sparkle, {
          toValue: 1,
          duration: 1300,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(sparkle, {
          toValue: 0,
          duration: 1300,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    floatLoop.start();
    sparkleLoop.start();
    return () => {
      floatLoop.stop();
      sparkleLoop.stop();
    };
  }, [float, sparkle]);

  const translateY = float.interpolate({ inputRange: [0, 1], outputRange: [0, -7] });
  const sparkleScale = sparkle.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1.14] });
  const sparkleOpacity = sparkle.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });

  return (
    <View style={styles.heroMascotWrap}>
      <Animated.Text
        style={[
          styles.sparkleLeft,
          { opacity: sparkleOpacity, transform: [{ scale: sparkleScale }] },
        ]}
      >
        ✨
      </Animated.Text>
      <Animated.View style={[styles.heroMedallion, { transform: [{ translateY }] }]}>
        <Image
          source={require('../assets/paw-hedgehog-body.png')}
          resizeMode="contain"
          style={styles.heroHedgehog}
        />
      </Animated.View>
      <Animated.Text
        style={[
          styles.sparkleRight,
          { opacity: sparkleOpacity, transform: [{ scale: sparkleScale }] },
        ]}
      >
        ✨
      </Animated.Text>
    </View>
  );
}

export function AssistantView({ onClose }: { onClose: () => void }) {
  const styles = useStyles(makeStyles);
  const { colors, tile } = useTheme();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const router = useRouter();
  const data = useData();
  // Ask Paw answers about the pet chosen anywhere in the app; choosing one here changes it everywhere.
  const { pets, activePetId: selectedPetId, setActivePetId: setSelectedPetId } = data;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  // Menus & Modals
  const [petMenuOpen, setPetMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [history, setHistory] = useState<SavedSession[]>([
    {
      id: 'h1',
      petName: 'Bruno',
      petEmoji: '🐶',
      title: 'What medicines is Bruno on?',
      when: 'Yesterday · 6:20 PM',
    },
    {
      id: 'h2',
      petName: 'Mimi',
      petEmoji: '🐱',
      title: 'When is the next vaccine due?',
      when: 'Last week · 2:10 PM',
    },
  ]);

  const pet = pets.find((p) => p.id === selectedPetId) ?? pets[0];

  const fill = (q: string) => q.replace(/\{pet\}/g, pet.name);
  const promptCards = [
    { id: 'vax', emoji: '💉', bg: colors.sageSoft, text: fill(SUGGESTED_QUESTIONS[0]) },
    { id: 'med', emoji: '💊', bg: '#F7E7CE', text: fill(SUGGESTED_QUESTIONS[1]) },
    { id: 'visit', emoji: '🩺', bg: '#DFEBE8', text: fill(SUGGESTED_QUESTIONS[3]) },
    { id: 'doc', emoji: '📸', bg: '#E2ECF2', text: 'Add a document' },
  ];

  const sendPrompt = (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || isTyping) return;
    if (clean === 'Add a document' || clean === 'Analyze a document') {
      router.push('/more/snap');
      return;
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
      at: nowTime(),
    };

    if (messages.length === 0) {
      setHistory((prev) => [
        {
          id: `h-${Date.now()}`,
          petName: pet.name,
          petEmoji: pet.emoji,
          title: clean,
          when: `Today · ${nowTime()}`,
        },
        ...prev,
      ]);
    }

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setIsTyping(true);

    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 60);

    setTimeout(() => {
      const ans = answerFromRecords(data, pet.id, clean);
      const replyMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: ans.text,
        at: nowTime(),
        cites: ans.cites,
        found: ans.found,
      };
      setMessages((prev) => [...prev, replyMsg]);
      setIsTyping(false);
      setTimeout(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
      }, 60);
    }, 650);
  };

  const startNewChat = () => {
    setMessages([]);
    setIsTyping(false);
    setMoreMenuOpen(false);
  };

  return (
    <ModalScreen>
      <PawPrints />

      {/* ---------- Top Header Bar (Back | Pet Selector | ••• Menu) ---------- */}
      <View style={styles.topBar}>
        <Pressable
          onPress={onClose}
          style={({ pressed }) => [styles.circleBtn, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>

        {/* Center Pet Selector Pill */}
        <Pressable
          onPress={() => setPetMenuOpen(true)}
          style={({ pressed }) => [styles.petSelectorPill, pressed && styles.pressedSoft]}
          accessibilityRole="button"
          accessibilityLabel="Select pet"
        >
          <View style={styles.petPillAvatar}>
            <Text style={{ fontSize: 15 }}>{pet.emoji}</Text>
          </View>
          <Text style={styles.petPillName}>{pet.name}</Text>
          <Ionicons name="chevron-down" size={16} color={colors.muted} />
        </Pressable>

        {/* Upper-right ••• Menu Button */}
        <Pressable
          onPress={() => setMoreMenuOpen(true)}
          style={({ pressed }) => [styles.circleBtn, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Assistant options"
        >
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.text} />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        {/* ---------- Hero State OR Interactive Chat ---------- */}
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={
            messages.length === 0 ? styles.heroScroll : styles.chatScroll
          }
          showsVerticalScrollIndicator={false}
        >
          {messages.length === 0 ? (
            <>
              <FadeIn>
                <PawHeroMascot />
                <Text style={styles.heroTitle}>How can I help with {pet.name}?</Text>
                <Text style={styles.heroSub}>Answers come only from your saved records</Text>
              </FadeIn>

              <View style={styles.promptsList}>
                {promptCards.map((item, idx) => (
                  <FadeIn key={item.id} delay={80 + idx * 55}>
                    <Pressable
                      onPress={() => sendPrompt(item.text)}
                      style={({ pressed }) => [styles.promptCard, pressed && styles.pressedSoft]}
                    >
                      <View style={[styles.promptIconTile, { backgroundColor: tile(item.bg) }]}>
                        <Text style={styles.promptEmoji}>{item.emoji}</Text>
                      </View>
                      <Text style={styles.promptText}>{item.text}</Text>
                      <Ionicons name="arrow-forward" size={16} color={colors.tanInk} />
                    </Pressable>
                  </FadeIn>
                ))}
              </View>
            </>
          ) : (
            <View style={{ gap: 14 }}>
              {messages.map((m) => {
                const isUser = m.role === 'user';
                return (
                  <FadeIn key={m.id}>
                    <View style={[styles.msgRow, isUser && styles.msgRowUser]}>
                      {!isUser && (
                        <View style={styles.msgAvatar}>
                          <Image
                            source={require('../assets/paw-hedgehog-body.png')}
                            resizeMode="contain"
                            style={{ width: 26, height: 26 }}
                          />
                        </View>
                      )}
                      <View style={[styles.msgBubble, isUser ? styles.msgBubbleUser : styles.msgBubbleAi]}>
                        <Text style={[styles.msgText, isUser && styles.msgTextUser]}>{m.text}</Text>
                        {!isUser && m.cites && m.cites.length > 0 && (
                          <View style={{ gap: 6, marginTop: 8 }}>
                            <Text style={styles.msgTime}>Source{m.cites.length > 1 ? 's' : ''}</Text>
                            {m.cites.map((c) => (
                              <Pressable key={c.label} onPress={() => router.push(c.href as never)} style={styles.citeChip} accessibilityRole="link">
                                <Ionicons name="document-text-outline" size={14} color={colors.tanInk} />
                                <Text style={styles.citeText} numberOfLines={1}>{c.label}</Text>
                                <Ionicons name="chevron-forward" size={12} color={colors.tanInk} />
                              </Pressable>
                            ))}
                          </View>
                        )}
                        {!isUser && m.found === false && (
                          <Pressable onPress={() => router.push('/more/chat')} style={styles.citeChip} accessibilityRole="link">
                            <Ionicons name="chatbubble-ellipses-outline" size={14} color={colors.tanInk} />
                            <Text style={styles.citeText}>Ask the clinic in chat</Text>
                          </Pressable>
                        )}
                        <Text style={[styles.msgTime, isUser && styles.msgTimeUser]}>{m.at}</Text>
                      </View>
                    </View>
                  </FadeIn>
                );
              })}

              {isTyping && (
                <View style={styles.msgRow}>
                  <View style={styles.msgAvatar}>
                    <Image
                      source={require('../assets/paw-hedgehog-body.png')}
                      resizeMode="contain"
                      style={{ width: 26, height: 26 }}
                    />
                  </View>
                  <View style={[styles.msgBubble, styles.msgBubbleAi, { paddingVertical: 12 }]}>
                    <Text style={styles.typingText}>Paw is thinking... 🐾</Text>
                  </View>
                </View>
              )}
            </View>
          )}
        </ScrollView>

        {/* ---------- Bottom Composer Bar ---------- */}
        <View style={styles.composerArea}>
          <View style={styles.composerRow}>
            <Pressable
              onPress={() => sendPrompt('Analyze a document')}
              style={({ pressed }) => [styles.composerIconBtn, pressed && styles.pressed]}
              accessibilityLabel="Attach document"
            >
              <Ionicons name="add" size={22} color={colors.text} />
            </Pressable>

            <View style={styles.inputPill}>
              <TextInput
                value={inputText}
                onChangeText={setInputText}
                placeholder="Ask about saved records..."
                placeholderTextColor={colors.muted}
                style={styles.input}
                returnKeyType="send"
                onSubmitEditing={() => sendPrompt(inputText)}
              />
            </View>

            <Pressable
              onPress={() => sendPrompt(inputText)}
              disabled={!inputText.trim() || isTyping}
              style={({ pressed }) => [
                styles.sendBtn,
                inputText.trim() && !isTyping && styles.sendBtnActive,
                pressed && styles.pressed,
              ]}
              accessibilityLabel="Send message"
            >
              <Ionicons
                name="arrow-up"
                size={20}
                color={inputText.trim() && !isTyping ? colors.onPrimary : colors.muted}
              />
            </Pressable>
          </View>

          <Text style={styles.disclaimer}>
            Paw only reads saved records. It does not give medical advice.
          </Text>
        </View>
      </KeyboardAvoidingView>

      {/* ---------- Pet Selector Modal ---------- */}
      <Modal visible={petMenuOpen} transparent animationType="fade" onRequestClose={() => setPetMenuOpen(false)}>
        <Pressable style={styles.centerBackdrop} onPress={() => setPetMenuOpen(false)}>
          <View style={styles.popoverCard}>
            <Text style={styles.popoverTitle}>Ask Paw about...</Text>
            {pets.map((p) => {
              const active = p.id === selectedPetId;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => {
                    setSelectedPetId(p.id);
                    setPetMenuOpen(false);
                  }}
                  style={[styles.petOption, active && styles.petOptionActive]}
                >
                  <Text style={{ fontSize: 20 }}>{p.emoji}</Text>
                  <Text style={[styles.petOptionText, active && { color: colors.onPrimary }]}>{p.name}</Text>
                  {active && <Ionicons name="checkmark-circle" size={18} color={colors.onPrimary} />}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>

      {/* ---------- Upper-Right ••• Popover Menu (Chat History | Analyze a document | New Chat) ---------- */}
      <Modal visible={moreMenuOpen} transparent animationType="fade" onRequestClose={() => setMoreMenuOpen(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setMoreMenuOpen(false)}>
          <View style={styles.menuCard}>
            <Pressable
              onPress={() => {
                setMoreMenuOpen(false);
                setHistoryOpen(true);
              }}
              style={({ pressed }) => [styles.menuRow, pressed && styles.pressedSoft]}
            >
              <View style={[styles.menuIcon, { backgroundColor: colors.bgSoft }]}>
                <Ionicons name="time-outline" size={18} color={colors.text} />
              </View>
              <Text style={styles.menuRowText}>Chat History</Text>
            </Pressable>

            <View style={styles.menuDivider} />

            <Pressable
              onPress={() => {
                setMoreMenuOpen(false);
                sendPrompt('Analyze a document');
              }}
              style={({ pressed }) => [styles.menuRow, pressed && styles.pressedSoft]}
            >
              <View style={[styles.menuIcon, { backgroundColor: tile('#E2ECF2') }]}>
                <Ionicons name="document-text-outline" size={18} color={colors.text} />
              </View>
              <Text style={[styles.menuRowText, { flex: 1 }]}>Analyze a document</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.tanInk} />
            </Pressable>

            {messages.length > 0 && (
              <>
                <View style={styles.menuDivider} />
                <Pressable
                  onPress={startNewChat}
                  style={({ pressed }) => [styles.menuRow, pressed && styles.pressedSoft]}
                >
                  <View style={[styles.menuIcon, { backgroundColor: colors.sageSoft }]}>
                    <Ionicons name="sparkles-outline" size={18} color={colors.sageDark} />
                  </View>
                  <Text style={styles.menuRowText}>New Chat</Text>
                </Pressable>
              </>
            )}
          </View>
        </Pressable>
      </Modal>

      {/* ---------- Chat History Modal ---------- */}
      <Modal visible={historyOpen} transparent animationType="fade" onRequestClose={() => setHistoryOpen(false)}>
        <Pressable style={styles.centerBackdrop} onPress={() => setHistoryOpen(false)}>
          <Pressable style={styles.historyCard} onPress={(e) => e.stopPropagation()}>
            <View style={styles.historyHeader}>
              <Text style={styles.popoverTitle}>Chat History 🕒</Text>
              <Pressable onPress={() => setHistoryOpen(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>
            <View style={{ gap: 10, marginTop: 12 }}>
              {history.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    setHistoryOpen(false);
                    sendPrompt(item.title);
                  }}
                  style={({ pressed }) => [styles.historyRow, pressed && styles.pressedSoft]}
                >
                  <Text style={{ fontSize: 22 }}>{item.petEmoji}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.historyTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.historyWhen}>
                      {item.petName} · {item.when}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.tanInk} />
                </Pressable>
              ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </ModalScreen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'android' ? 10 : 6,
    paddingBottom: 10,
  },
  circleBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    borderBottomWidth: 2.5,
    ...shadow,
  },
  petSelectorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 999,
    paddingVertical: 6,
    paddingLeft: 8,
    paddingRight: 14,
    borderWidth: 1.5,
    borderColor: colors.caramel,
    borderBottomWidth: 3,
    ...shadow,
  },
  petPillAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.bgSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  petPillName: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
  },

  heroScroll: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 24,
    justifyContent: 'center',
  },
  chatScroll: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 20,
  },

  heroMascotWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  heroMedallion: {
    width: 86,
    height: 86,
    borderRadius: 30,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.caramel,
    borderBottomWidth: 5,
    borderBottomColor: colors.tan,
    ...shadow,
    shadowOpacity: 0.18,
  },
  heroHedgehog: {
    width: 60,
    height: 62,
  },
  sparkleLeft: {
    fontSize: 20,
    marginRight: 10,
    marginBottom: 28,
  },
  sparkleRight: {
    fontSize: 18,
    marginLeft: 10,
    marginTop: 28,
  },
  heroTitle: {
    fontSize: 25,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'center',
  },
  heroSub: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.muted,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 24,
  },

  promptsList: {
    gap: 12,
  },
  promptCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 22,
    paddingVertical: 15,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.line,
    borderBottomWidth: 3.5,
    ...shadow,
  },
  promptIconTile: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.tileBorder,
  },
  promptEmoji: { fontSize: 19 },
  promptText: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '700',
    color: colors.text,
    lineHeight: 21,
  },

  // Chat Messages
  msgRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  msgRowUser: {
    justifyContent: 'flex-end',
  },
  msgAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.caramel,
  },
  msgBubble: {
    maxWidth: '80%',
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 11,
    ...shadow,
    shadowOpacity: 0.08,
  },
  msgBubbleAi: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderBottomLeftRadius: 6,
  },
  msgBubbleUser: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: 6,
  },
  msgText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
    lineHeight: 21,
  },
  msgTextUser: {
    color: colors.onPrimary,
  },
  citeChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.bgSoft, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7, borderWidth: 1, borderColor: colors.line, alignSelf: 'flex-start', maxWidth: '100%' },
  citeText: { fontSize: 12.5, fontWeight: '800', color: colors.text, flexShrink: 1 },
  msgTime: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.muted,
    marginTop: 5,
    alignSelf: 'flex-end',
  },
  msgTimeUser: {
    color: colors.onPrimarySoft,
  },
  typingText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.muted,
  },

  // Composer
  composerArea: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 12 : 10,
    backgroundColor: colors.bg,
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  composerIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    borderBottomWidth: 2.5,
    ...shadow,
  },
  inputPill: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: Platform.OS === 'ios' ? 11 : 6,
    borderWidth: 1.5,
    borderColor: colors.line,
    ...shadow,
    shadowOpacity: 0.06,
  },
  input: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.bgSoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  sendBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
    borderBottomWidth: 2.5,
    borderBottomColor: colors.primaryEdge,
  },
  disclaimer: {
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '600',
    color: colors.muted,
    marginTop: 8,
  },

  // Popovers & Modals
  centerBackdrop: {
    flex: 1,
    backgroundColor: colors.backdrop,
    justifyContent: 'center',
    padding: 24,
  },
  popoverCard: {
    backgroundColor: colors.card,
    borderRadius: 24,
    padding: 16,
    borderWidth: 1.5,
    borderColor: colors.caramel,
    borderBottomWidth: 4,
    borderBottomColor: colors.line,
    ...shadow,
    gap: 8,
  },
  popoverTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 4,
  },
  petOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.bgSoft,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  petOptionActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  petOptionText: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '800',
    color: colors.text,
  },

  menuBackdrop: {
    flex: 1,
    backgroundColor: colors.backdropSoft,
    alignItems: 'flex-end',
    paddingTop: Platform.OS === 'ios' ? 104 : 66,
    paddingRight: 18,
  },
  menuCard: {
    width: 230,
    backgroundColor: colors.card,
    borderRadius: 22,
    padding: 8,
    borderWidth: 1.5,
    borderColor: colors.caramel,
    borderBottomWidth: 4,
    borderBottomColor: colors.line,
    ...shadow,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 14,
  },
  menuIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuRowText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  menuDivider: {
    height: 1,
    backgroundColor: colors.line,
    marginHorizontal: 8,
  },

  historyCard: {
    backgroundColor: colors.card,
    borderRadius: 26,
    padding: 18,
    borderWidth: 1.5,
    borderColor: colors.caramel,
    borderBottomWidth: 4,
    borderBottomColor: colors.line,
    ...shadow,
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.bgSoft,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  historyTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: colors.text,
  },
  historyWhen: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
    marginTop: 2,
  },

  pressed: { opacity: 0.85, transform: [{ scale: 0.94 }] },
  pressedSoft: { opacity: 0.88, transform: [{ scale: 0.985 }] },
});
