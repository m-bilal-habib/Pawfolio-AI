import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { Text, TextInput } from './BrandText';
import { shadow } from '../pawfolio';
import { useData } from '../store';
import {
  CalendarPickerModal,
  formatShortDate,
  TODAY_DATE,
  toDateKey,
} from './CalendarPickerModal';
import { Palette, useStyles, useTheme } from '../theme';

export type ActivityTypeId =
  | 'feeding'
  | 'walk'
  | 'eye_care'
  | 'training'
  | 'tooth_brushing'
  | 'medicine'
  | 'vet_visit'
  | 'grooming';

export type ActivityTypeDef = {
  id: ActivityTypeId;
  label: string;
  emoji: string;
  bg: string;
  accent: string;
  defaultAction: string;
};

export const ACTIVITY_TYPES: ActivityTypeDef[] = [
  { id: 'feeding', label: 'Feeding', emoji: '🍽️', bg: '#F7E7CE', accent: '#A86E2E', defaultAction: 'feed' },
  { id: 'walk', label: 'Walk', emoji: '🐕', bg: '#E3EADF', accent: '#4F6A4A', defaultAction: 'walk' },
  { id: 'eye_care', label: 'Eye care', emoji: '👁️', bg: '#EFE4EE', accent: '#7D5478', defaultAction: 'do eye care for' },
  { id: 'training', label: 'Training', emoji: '🧠', bg: '#DFEBE8', accent: '#3D7068', defaultAction: 'train' },
  { id: 'tooth_brushing', label: 'Tooth brushing', emoji: '🪥', bg: '#E2ECF2', accent: '#476E85', defaultAction: 'brush teeth for' },
  { id: 'medicine', label: 'Medicine', emoji: '💊', bg: '#F7E2D8', accent: '#9A4F33', defaultAction: 'give medicine to' },
  { id: 'vet_visit', label: 'Vet visit', emoji: '🩺', bg: '#F1E5D8', accent: '#6E4F3A', defaultAction: 'take to the vet:' },
  { id: 'grooming', label: 'Grooming', emoji: '✨', bg: '#F5E9DC', accent: '#8E6240', defaultAction: 'groom' },
];

export const getActivityType = (id: ActivityTypeId) =>
  ACTIVITY_TYPES.find((t) => t.id === id) ?? ACTIVITY_TYPES[0];

export const REPEAT_OPTIONS = ['Never', 'Daily', '2 times a day', 'Weekly', 'Monthly'] as const;
export type RepeatOption = (typeof REPEAT_OPTIONS)[number];

export const QUICK_WELLBEING_TAGS = [
  'Good wellbeing',
  'Normal appetite',
  'Active',
  'Playful',
  'Sleepy',
];

export const TIME_PRESETS = [
  '7:00 AM',
  '8:30 AM',
  '12:30 PM',
  '2:00 PM',
  '5:00 PM',
  '7:30 PM',
  '9:00 PM',
];

export const DATE_PRESETS = [
  { key: 'today', chip: 'Today' },
  { key: 'tomorrow', chip: 'Tomorrow' },
  { key: 'week', chip: 'In a week' },
  { key: 'month', chip: 'In a month' },
];

export type ScheduleEvent = {
  id: string;
  type: ActivityTypeId;
  petId: string;
  dateLabel: string;
  dateKey: string;
  time: string;
  completed: boolean;
  hasPhoto: boolean;
  notes: string;
  tags: string[];
  additionalInfo: string;
};

export type ScheduleReminder = {
  id: string;
  type: ActivityTypeId;
  petId: string;
  repeat: RepeatOption;
  dateLabel: string;
  time: string;
  message: string;
  active: boolean;
};

// =========================================================================
// 1. Pet Picker Modal (opened from upper-left circular Paw button)
// =========================================================================
export function PetPickerModal({
  visible,
  selectedPetId,
  onSelect,
  onClose,
}: {
  visible: boolean;
  selectedPetId: string; // 'all' | pet.id
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const { pets } = useData();
  const styles = useStyles(makeStyles);
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      anim.setValue(0);
      Animated.spring(anim, {
        toValue: 1,
        tension: 120,
        friction: 11,
        useNativeDriver: true,
      }).start();
    }
  }, [visible, anim]);

  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] });
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] });

  const options = [
    { id: 'all', name: 'All Pets', emoji: '🐾', subtitle: 'Combined schedule' },
    ...pets.map((p) => ({
      id: p.id,
      name: p.name,
      emoji: p.emoji,
      subtitle: `${p.doses.length} clinic ${p.doses.length === 1 ? 'dose' : 'doses'} today`,
    })),
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.popoverBackdrop} onPress={onClose}>
        <Animated.View
          style={[
            styles.popoverCard,
            { opacity: anim, transform: [{ translateY }, { scale }] },
          ]}
        >
          <View style={styles.popoverHeader}>
            <Text style={styles.popoverTitle}>Choose Pet</Text>
            <Text style={styles.popoverSub}>Filter calendar & reminders</Text>
          </View>

          {options.map((opt) => {
            const active = opt.id === selectedPetId;
            return (
              <Pressable
                key={opt.id}
                onPress={() => {
                  onSelect(opt.id);
                  onClose();
                }}
                style={({ pressed }) => [
                  styles.petOption,
                  active && styles.petOptionActive,
                  pressed && styles.pressedSoft,
                ]}
              >
                <View style={[styles.petOptionIcon, active && styles.petOptionIconActive]}>
                  <Text style={styles.petOptionEmoji}>{opt.emoji}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.petOptionName, active && styles.petOptionNameActive]}>
                    {opt.name}
                  </Text>
                  <Text style={[styles.petOptionSub, active && styles.petOptionSubActive]}>
                    {opt.subtitle}
                  </Text>
                </View>
                {active && (
                  <View style={styles.checkPill}>
                    <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                  </View>
                )}
              </Pressable>
            );
          })}
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

// =========================================================================
// 2. New Event Modal (faithful to Pettify New Event sheet in Pawfolio theme)
// =========================================================================
export function NewEventModal({
  visible,
  defaultPetId,
  selectedDate,
  onSave,
  onClose,
}: {
  visible: boolean;
  defaultPetId: string;
  selectedDate: Date;
  onSave: (event: Omit<ScheduleEvent, 'id'>, alsoCreateReminder: boolean) => void;
  onClose: () => void;
}) {
  const { pets } = useData();
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const [typeId, setTypeId] = useState<ActivityTypeId>('feeding');
  const [petId, setPetId] = useState<string>(defaultPetId === 'all' ? pets[0].id : defaultPetId);
  const [eventDate, setEventDate] = useState<Date>(selectedDate);
  const [timeIdx, setTimeIdx] = useState(1);
  const [completed, setCompleted] = useState(false);
  const [hasPhoto, setHasPhoto] = useState(false);
  const [notes, setNotes] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [additionalInfo, setAdditionalInfo] = useState('');
  const [createReminder, setCreateReminder] = useState(false);
  const [showTypePicker, setShowTypePicker] = useState(false);
  const [showPetPicker, setShowPetPicker] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);

  useEffect(() => {
    if (visible) {
      setPetId(defaultPetId === 'all' ? pets[0].id : defaultPetId);
      setEventDate(new Date(selectedDate));
      setCompleted(false);
      setHasPhoto(false);
      setNotes('');
      setSelectedTags([]);
      setAdditionalInfo('');
      setCreateReminder(false);
      setShowTypePicker(false);
      setShowPetPicker(false);
      setCalendarOpen(false);
    }
  }, [visible, defaultPetId, selectedDate]);

  const currentType = getActivityType(typeId);
  const currentPet = pets.find((p) => p.id === petId) ?? pets[0];
  const currentTime = TIME_PRESETS[timeIdx];

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSave = () => {
    onSave(
      {
        type: typeId,
        petId,
        dateLabel: formatShortDate(eventDate),
        dateKey: toDateKey(eventDate),
        time: currentTime,
        completed,
        hasPhoto,
        notes: notes.trim(),
        tags: selectedTags,
        additionalInfo: additionalInfo.trim(),
      },
      createReminder
    );
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.sheetRoot}>
        {/* Header */}
        <View style={styles.sheetHeader}>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.circleBtn, pressed && styles.pressed]}
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
          <Text style={styles.sheetTitle}>New Event</Text>
          <Pressable
            onPress={handleSave}
            style={({ pressed }) => [styles.circleBtnPrimary, pressed && styles.pressed]}
            accessibilityLabel="Save event"
          >
            <Ionicons name="checkmark" size={22} color={colors.onPrimary} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.sheetScroll} showsVerticalScrollIndicator={false}>
          {/* Main Details Card */}
          <View style={styles.formCard}>
            {/* Event Type */}
            <Pressable style={styles.formRow} onPress={() => setShowTypePicker((v) => !v)}>
              <Text style={styles.formLabel}>Event Type</Text>
              <View style={styles.selectorValue}>
                <Text style={styles.selectorEmoji}>{currentType.emoji}</Text>
                <Text style={styles.selectorText}>{currentType.label}</Text>
                <Ionicons name="chevron-expand" size={16} color={colors.tanInk} />
              </View>
            </Pressable>

            {showTypePicker && (
              <View style={styles.inlineChipWrap}>
                {ACTIVITY_TYPES.map((t) => {
                  const active = t.id === typeId;
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => {
                        setTypeId(t.id);
                        setShowTypePicker(false);
                      }}
                      style={[styles.inlineChip, active && styles.inlineChipActive]}
                    >
                      <Text style={styles.inlineChipEmoji}>{t.emoji}</Text>
                      <Text style={[styles.inlineChipText, active && styles.inlineChipTextActive]}>
                        {t.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <View style={styles.divider} />

            {/* Pet */}
            <Pressable style={styles.formRow} onPress={() => setShowPetPicker((v) => !v)}>
              <Text style={styles.formLabel}>Pet</Text>
              <View style={styles.selectorValue}>
                <Text style={styles.selectorEmoji}>{currentPet.emoji}</Text>
                <Text style={styles.selectorText}>{currentPet.name}</Text>
                <Ionicons name="chevron-expand" size={16} color={colors.tanInk} />
              </View>
            </Pressable>

            {showPetPicker && (
              <View style={styles.inlineChipWrap}>
                {pets.map((p) => {
                  const active = p.id === petId;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => {
                        setPetId(p.id);
                        setShowPetPicker(false);
                      }}
                      style={[styles.inlineChip, active && styles.inlineChipActive]}
                    >
                      <Text style={styles.inlineChipEmoji}>{p.emoji}</Text>
                      <Text style={[styles.inlineChipText, active && styles.inlineChipTextActive]}>
                        {p.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <View style={styles.divider} />

            {/* Date and Time */}
            <View style={styles.formRow}>
              <Text style={styles.formLabel}>Date & Time</Text>
              <View style={styles.pillGroup}>
                <Pressable
                  onPress={() => setCalendarOpen(true)}
                  style={({ pressed }) => [styles.timeChip, pressed && styles.pressedSoft]}
                >
                  <Text style={styles.timeChipText}>{formatShortDate(eventDate)}</Text>
                </Pressable>
                <Pressable
                  onPress={() => setTimeIdx((i) => (i + 1) % TIME_PRESETS.length)}
                  style={({ pressed }) => [styles.timeChip, pressed && styles.pressedSoft]}
                >
                  <Text style={styles.timeChipText}>{currentTime}</Text>
                </Pressable>
              </View>
            </View>
          </View>

          {/* Mark as Completed */}
          <View style={styles.formCard}>
            <View style={styles.formRow}>
              <Text style={styles.formLabel}>Mark as Completed</Text>
              <Switch
                value={completed}
                onValueChange={setCompleted}
                trackColor={{ false: colors.line, true: colors.sage }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>
          <Text style={styles.helperCaption}>For events that already happened</Text>

          {/* Photo */}
          <Text style={styles.groupHeading}>Photo</Text>
          <Pressable
            onPress={() => setHasPhoto((v) => !v)}
            style={({ pressed }) => [styles.photoCard, hasPhoto && styles.photoCardAdded, pressed && styles.pressedSoft]}
          >
            <Ionicons
              name={hasPhoto ? 'checkmark-circle' : 'add'}
              size={22}
              color={hasPhoto ? colors.sageDark : colors.text}
            />
            <Text style={[styles.photoCardText, hasPhoto && { color: colors.sageDark }]}>
              {hasPhoto ? '📸 Photo attached (tap to remove)' : 'Add Photo'}
            </Text>
          </Pressable>

          {/* Notes */}
          <Text style={styles.groupHeading}>Notes</Text>
          <View style={styles.formCard}>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Add notes about the event..."
              placeholderTextColor={colors.muted}
              multiline
              style={styles.notesInput}
            />
            <View style={styles.divider} />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.quickTagsRow}
            >
              {QUICK_WELLBEING_TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <Pressable
                    key={tag}
                    onPress={() => toggleTag(tag)}
                    style={[styles.quickTag, active && styles.quickTagActive]}
                  >
                    <Text style={[styles.quickTagText, active && styles.quickTagTextActive]}>
                      {active ? '✓ ' : ''}
                      {tag}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Additional Information */}
          <Text style={styles.groupHeading}>Additional Information</Text>
          <View style={styles.formCard}>
            <TextInput
              value={additionalInfo}
              onChangeText={setAdditionalInfo}
              placeholder="Weight, dosage, location, etc."
              placeholderTextColor={colors.muted}
              style={styles.singleInput}
            />
          </View>

          {/* Create Reminder */}
          <View style={[styles.formCard, { marginTop: 16 }]}>
            <View style={styles.formRow}>
              <Text style={styles.formLabel}>Create Reminder</Text>
              <Switch
                value={createReminder}
                onValueChange={setCreateReminder}
                trackColor={{ false: colors.line, true: colors.sage }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>
          <Text style={styles.helperCaption}>Get notified about this event</Text>
        </ScrollView>

        <CalendarPickerModal
          visible={calendarOpen}
          selectedDate={eventDate}
          title="Select Date"
          onSelectDate={(d) => setEventDate(d)}
          onClose={() => setCalendarOpen(false)}
        />
      </View>
    </Modal>
  );
}

// =========================================================================
// 3. Add Reminder Modal (faithful to Pettify Add Reminder sheet in Pawfolio theme)
// =========================================================================
export function AddReminderModal({
  visible,
  defaultPetId,
  onSave,
  onClose,
}: {
  visible: boolean;
  defaultPetId: string;
  onSave: (reminder: Omit<ScheduleReminder, 'id'>) => void;
  onClose: () => void;
}) {
  const { pets } = useData();
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const [typeId, setTypeId] = useState<ActivityTypeId>('feeding');
  const [petId, setPetId] = useState<string>(defaultPetId === 'all' ? pets[0].id : defaultPetId);
  const [repeat, setRepeat] = useState<RepeatOption>('Never');
  const [presetKey, setPresetKey] = useState('tomorrow');
  const [remDate, setRemDate] = useState<Date>(new Date(2026, 10, 25));
  const [timeIdx, setTimeIdx] = useState(0);
  const [message, setMessage] = useState('');
  const [active, setActive] = useState(true);
  const [showTypePicker, setShowTypePicker] = useState(false);
  const [showPetPicker, setShowPetPicker] = useState(false);
  const [showRepeatPicker, setShowRepeatPicker] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);

  const buildDefaultMessage = (tId: ActivityTypeId, pId: string) => {
    const t = getActivityType(tId);
    const p = pets.find((x) => x.id === pId) ?? pets[0];
    return `Time to ${t.defaultAction} ${p.name} ${t.emoji}`;
  };

  useEffect(() => {
    if (visible) {
      const initialPet = defaultPetId === 'all' ? pets[0].id : defaultPetId;
      setTypeId('feeding');
      setPetId(initialPet);
      setRepeat('Never');
      setPresetKey('tomorrow');
      setRemDate(new Date(2026, 10, 25));
      setTimeIdx(0);
      setMessage(buildDefaultMessage('feeding', initialPet));
      setActive(true);
      setShowTypePicker(false);
      setShowPetPicker(false);
      setShowRepeatPicker(false);
      setCalendarOpen(false);
    }
  }, [visible, defaultPetId]);

  const currentType = getActivityType(typeId);
  const currentPet = pets.find((p) => p.id === petId) ?? pets[0];
  const currentTime = TIME_PRESETS[timeIdx];

  const handleSelectType = (nextType: ActivityTypeId) => {
    setTypeId(nextType);
    setMessage(buildDefaultMessage(nextType, petId));
    setShowTypePicker(false);
  };

  const handleSelectPet = (nextPet: string) => {
    setPetId(nextPet);
    setMessage(buildDefaultMessage(typeId, nextPet));
    setShowPetPicker(false);
  };

  const handleSave = () => {
    onSave({
      type: typeId,
      petId,
      repeat,
      dateLabel: formatShortDate(remDate),
      time: currentTime,
      message: message.trim() || buildDefaultMessage(typeId, petId),
      active,
    });
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.sheetRoot}>
        {/* Header */}
        <View style={styles.sheetHeader}>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.circleBtn, pressed && styles.pressed]}
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
          <Text style={styles.sheetTitle}>Add Reminder</Text>
          <Pressable
            onPress={handleSave}
            style={({ pressed }) => [styles.circleBtnPrimary, pressed && styles.pressed]}
            accessibilityLabel="Save reminder"
          >
            <Ionicons name="checkmark" size={22} color={colors.onPrimary} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.sheetScroll} showsVerticalScrollIndicator={false}>
          <Text style={styles.groupHeading}>Reminder Details</Text>
          <View style={styles.formCard}>
            {/* Type */}
            <Pressable style={styles.formRow} onPress={() => setShowTypePicker((v) => !v)}>
              <Text style={styles.formLabel}>Type</Text>
              <View style={styles.selectorValue}>
                <Text style={styles.selectorEmoji}>{currentType.emoji}</Text>
                <Text style={styles.selectorText}>{currentType.label}</Text>
                <Ionicons name="chevron-expand" size={16} color={colors.tanInk} />
              </View>
            </Pressable>

            {showTypePicker && (
              <View style={styles.inlineChipWrap}>
                {ACTIVITY_TYPES.map((t) => {
                  const isAct = t.id === typeId;
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => handleSelectType(t.id)}
                      style={[styles.inlineChip, isAct && styles.inlineChipActive]}
                    >
                      <Text style={styles.inlineChipEmoji}>{t.emoji}</Text>
                      <Text style={[styles.inlineChipText, isAct && styles.inlineChipTextActive]}>
                        {t.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <View style={styles.divider} />

            {/* Pet */}
            <Pressable style={styles.formRow} onPress={() => setShowPetPicker((v) => !v)}>
              <Text style={styles.formLabel}>Pet</Text>
              <View style={styles.selectorValue}>
                <Text style={styles.selectorEmoji}>{currentPet.emoji}</Text>
                <Text style={styles.selectorText}>{currentPet.name}</Text>
                <Ionicons name="chevron-expand" size={16} color={colors.tanInk} />
              </View>
            </Pressable>

            {showPetPicker && (
              <View style={styles.inlineChipWrap}>
                {pets.map((p) => {
                  const isAct = p.id === petId;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => handleSelectPet(p.id)}
                      style={[styles.inlineChip, isAct && styles.inlineChipActive]}
                    >
                      <Text style={styles.inlineChipEmoji}>{p.emoji}</Text>
                      <Text style={[styles.inlineChipText, isAct && styles.inlineChipTextActive]}>
                        {p.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <View style={styles.divider} />

            {/* Repeat */}
            <Pressable style={styles.formRow} onPress={() => setShowRepeatPicker((v) => !v)}>
              <Text style={styles.formLabel}>Repeat</Text>
              <View style={styles.selectorValue}>
                <Text style={styles.selectorText}>{repeat}</Text>
                <Ionicons name="chevron-expand" size={16} color={colors.tanInk} />
              </View>
            </Pressable>

            {showRepeatPicker && (
              <View style={styles.inlineChipWrap}>
                {REPEAT_OPTIONS.map((r) => {
                  const isAct = r === repeat;
                  return (
                    <Pressable
                      key={r}
                      onPress={() => {
                        setRepeat(r);
                        setShowRepeatPicker(false);
                      }}
                      style={[styles.inlineChip, isAct && styles.inlineChipActive]}
                    >
                      <Text style={[styles.inlineChipText, isAct && styles.inlineChipTextActive]}>
                        {r}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>

          {/* Date Card */}
          <View style={[styles.formCard, { marginTop: 14 }]}>
            <View style={styles.formRow}>
              <Text style={styles.formLabel}>Date</Text>
              <View style={styles.pillGroup}>
                <Pressable
                  onPress={() => setCalendarOpen(true)}
                  style={({ pressed }) => [styles.timeChip, pressed && styles.pressedSoft]}
                >
                  <Text style={styles.timeChipText}>{formatShortDate(remDate)}</Text>
                </Pressable>
                <Pressable
                  onPress={() => setTimeIdx((i) => (i + 1) % TIME_PRESETS.length)}
                  style={({ pressed }) => [styles.timeChip, pressed && styles.pressedSoft]}
                >
                  <Text style={styles.timeChipText}>{currentTime}</Text>
                </Pressable>
              </View>
            </View>
            <View style={styles.divider} />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.quickTagsRow}
            >
              {DATE_PRESETS.map((preset) => {
                const isAct = preset.key === presetKey;
                return (
                  <Pressable
                    key={preset.key}
                    onPress={() => {
                      setPresetKey(preset.key);
                      const d = new Date(TODAY_DATE);
                      if (preset.key === 'tomorrow') d.setDate(d.getDate() + 1);
                      else if (preset.key === 'week') d.setDate(d.getDate() + 7);
                      else if (preset.key === 'month') d.setMonth(d.getMonth() + 1);
                      setRemDate(d);
                    }}
                    style={[styles.quickTag, isAct && styles.quickTagActive]}
                  >
                    <Text style={[styles.quickTagText, isAct && styles.quickTagTextActive]}>
                      {preset.chip}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Message Card */}
          <Text style={styles.groupHeading}>Message</Text>
          <View style={styles.formCard}>
            <TextInput
              value={message}
              onChangeText={setMessage}
              placeholder="Reminder message..."
              placeholderTextColor={colors.muted}
              style={styles.singleInput}
            />
            <View style={styles.divider} />
            <Pressable
              onPress={() => setMessage(buildDefaultMessage(typeId, petId))}
              style={({ pressed }) => [styles.resetRow, pressed && styles.pressedSoft]}
            >
              <Ionicons name="refresh-outline" size={16} color={colors.tanInk} />
              <Text style={styles.resetText}>Reset to Default</Text>
            </Pressable>
          </View>

          {/* Settings Card */}
          <Text style={styles.groupHeading}>Settings</Text>
          <View style={styles.formCard}>
            <View style={styles.formRow}>
              <Text style={styles.formLabel}>Active</Text>
              <Switch
                value={active}
                onValueChange={setActive}
                trackColor={{ false: colors.line, true: colors.sage }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>
        </ScrollView>

        <CalendarPickerModal
          visible={calendarOpen}
          selectedDate={remDate}
          title="Select Date"
          disablePastDates
          onSelectDate={(d) => {
            setRemDate(d);
            setPresetKey('custom');
          }}
          onClose={() => setCalendarOpen(false)}
        />
      </View>
    </Modal>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  // Popover Pet Picker
  popoverBackdrop: {
    flex: 1,
    backgroundColor: colors.backdrop,
    paddingTop: Platform.OS === 'ios' ? 104 : 68,
    paddingLeft: 18,
  },
  popoverCard: {
    width: 256,
    backgroundColor: colors.card,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1.5,
    borderColor: colors.caramel,
    borderBottomWidth: 4,
    borderBottomColor: colors.line,
    ...shadow,
    shadowOpacity: 0.18,
    elevation: 8,
  },
  popoverHeader: {
    paddingHorizontal: 6,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    marginBottom: 8,
  },
  popoverTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
  },
  popoverSub: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
    marginTop: 2,
  },
  petOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 16,
    marginVertical: 3,
  },
  petOptionActive: {
    backgroundColor: colors.primary,
  },
  petOptionIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.bgSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  petOptionIconActive: {
    backgroundColor: colors.onPrimaryFaint,
  },
  petOptionEmoji: { fontSize: 19 },
  petOptionName: { fontSize: 15, fontWeight: '800', color: colors.text },
  petOptionNameActive: { color: colors.onPrimary },
  petOptionSub: { fontSize: 12, fontWeight: '600', color: colors.muted, marginTop: 1 },
  petOptionSubActive: { color: colors.onPrimarySoft },
  checkPill: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.sage,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Modal Sheets
  sheetRoot: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'ios' ? 18 : 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    backgroundColor: colors.bgSoft,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    borderBottomWidth: 2.5,
    ...shadow,
  },
  circleBtnPrimary: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2.5,
    borderBottomColor: colors.primaryEdge,
    ...shadow,
  },
  sheetScroll: {
    padding: 18,
    paddingBottom: 48,
  },
  groupHeading: {
    fontSize: 13.5,
    fontWeight: '800',
    color: colors.muted,
    marginTop: 18,
    marginBottom: 8,
    marginLeft: 4,
    letterSpacing: 0.3,
  },
  formCard: {
    backgroundColor: colors.card,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.line,
    borderBottomWidth: 3,
    ...shadow,
  },
  formRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    gap: 10,
  },
  formLabel: {
    fontSize: 15.5,
    fontWeight: '700',
    color: colors.text,
  },
  selectorValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.bgSoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
  },
  selectorEmoji: { fontSize: 15 },
  selectorText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: colors.text,
  },
  inlineChipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingBottom: 12,
  },
  inlineChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.bgSoft,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: colors.line,
  },
  inlineChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  inlineChipEmoji: { fontSize: 14 },
  inlineChipText: { fontSize: 13, fontWeight: '700', color: colors.text },
  inlineChipTextActive: { color: colors.onPrimary },
  divider: {
    height: 1,
    backgroundColor: colors.line,
    opacity: 0.75,
  },
  pillGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  timeChip: {
    backgroundColor: colors.bgSoft,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: colors.caramel,
  },
  timeChipText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.text,
  },
  helperCaption: {
    fontSize: 12.5,
    color: colors.muted,
    fontWeight: '600',
    marginTop: 7,
    marginLeft: 6,
  },
  photoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 15,
    borderWidth: 1.5,
    borderColor: colors.tan,
    borderStyle: 'dashed',
  },
  photoCardAdded: {
    backgroundColor: colors.sageSoft,
    borderColor: colors.sage,
    borderStyle: 'solid',
  },
  photoCardText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  notesInput: {
    minHeight: 78,
    textAlignVertical: 'top',
    fontSize: 15,
    color: colors.text,
    paddingVertical: 10,
    fontWeight: '500',
  },
  singleInput: {
    fontSize: 15,
    color: colors.text,
    paddingVertical: 12,
    fontWeight: '600',
  },
  quickTagsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 10,
  },
  quickTag: {
    backgroundColor: colors.bgSoft,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: colors.line,
  },
  quickTagActive: {
    backgroundColor: colors.sageSoft,
    borderColor: colors.sage,
  },
  quickTagText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.muted,
  },
  quickTagTextActive: {
    color: colors.sageDark,
  },
  resetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
  },
  resetText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.tanInk,
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.94 }] },
  pressedSoft: { opacity: 0.85, transform: [{ scale: 0.98 }] },
});
