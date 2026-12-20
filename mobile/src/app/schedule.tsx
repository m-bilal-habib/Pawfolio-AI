import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { Text } from '../components/BrandText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ClinicReminderRows } from '../components/ClinicReminders';
import { FadeIn } from '../components/FadeIn';
import { PawPrints } from '../components/PawPrints';
import {
  AddReminderModal,
  getActivityType,
  NewEventModal,
  PetPickerModal,
  ScheduleEvent,
  ScheduleReminder,
} from '../components/ScheduleModals';
import {
  CalendarPickerModal,
  formatMonthYear,
  isSameDay,
  TODAY_DATE,
  toDateKey,
} from '../components/CalendarPickerModal';
import { timeToMinutes } from '../dates';
import { calendarItems, daysWithItems, itemsOn, type CalendarItem } from '../calendarFeed';
import { useRouter } from 'expo-router';
import { shadow } from '../pawfolio';
import { RoutineTask, useData } from '../store';
import { Palette, useStyles, useTheme } from '../theme';

type TabMode = 'calendar' | 'reminders';

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function getWeekDates(anchor: Date): Date[] {
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  start.setDate(start.getDate() - start.getDay()); // Sunday
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

// Animated interactive task row with spring checkbox & 3D emoji badge
function TaskRow({
  task,
  checked,
  showPetTag,
  isLast,
  onToggle,
}: {
  task: RoutineTask;
  checked: boolean;
  showPetTag: boolean;
  isLast: boolean;
  onToggle: () => void;
}) {
  const styles = useStyles(makeStyles);
  const { colors, tile } = useTheme();
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const activity = getActivityType(task.type);
  const { pets } = useData();
  const pet = pets.find((p) => p.id === task.petId);

  const handlePress = () => {
    Animated.sequence([
      Animated.spring(scaleAnim, { toValue: 0.94, tension: 240, friction: 10, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: 1, tension: 180, friction: 8, useNativeDriver: true }),
    ]).start();
    onToggle();
  };

  return (
    <Pressable onPress={handlePress} style={({ pressed }) => [pressed && { opacity: 0.85 }]}>
      <Animated.View style={[styles.taskRow, !isLast && styles.taskDivider, { transform: [{ scale: scaleAnim }] }]}>
        {/* Interactive circular checkbox */}
        <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
          {checked && <Ionicons name="checkmark" size={16} color="#FFFFFF" />}
        </View>

        {/* 3D-styled rounded activity icon tile (muted when completed) */}
        <View
          style={[
            styles.activityTile,
            { backgroundColor: checked ? colors.bgSoft : tile(activity.bg), borderBottomColor: colors.line },
            checked && styles.activityTileDone,
          ]}
        >
          <Text style={[styles.activityEmoji, checked && { opacity: 0.45 }]}>{activity.emoji}</Text>
        </View>

        {/* Title & frequency with bold dark strikethrough bar when completed */}
        <View style={styles.taskMiddle}>
          <View style={styles.taskTitleRow}>
            <View style={styles.titleStrikeWrap}>
              <Text style={[styles.taskTitle, checked && styles.taskTitleDone]} numberOfLines={1}>
                {task.title}
              </Text>
              {checked && <View style={styles.darkStrikeLine} pointerEvents="none" />}
            </View>
            {showPetTag && pet && (
              <View style={[styles.miniPetPill, checked && { opacity: 0.6 }]}>
                <Text style={styles.miniPetText}>
                  {pet.emoji} {pet.name}
                </Text>
              </View>
            )}
          </View>
          <Text style={[styles.taskSub, checked && styles.taskSubDone]}>{task.frequency}</Text>
        </View>

        {/* Time */}
        <Text style={[styles.taskTime, checked && styles.taskTimeDone]}>{task.time}</Text>
      </Animated.View>
    </Pressable>
  );
}

// Floating & gently swaying 3D bell for empty Reminders state
function FloatingBell() {
  const styles = useStyles(makeStyles);
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 1, duration: 1700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0, duration: 1700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [anim]);

  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [0, -8] });
  const rotate = anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['-6deg', '0deg', '6deg'] });

  return (
    <Animated.View style={[styles.bellMedallion, { transform: [{ translateY }, { rotate }] }]}>
      <Text style={styles.bellEmoji}>🔔</Text>
    </Animated.View>
  );
}

const SOURCE_EMOJI: Record<CalendarItem['source'], string> = { clinic_follow_up: '🩺', clinic_vaccine: '💉', clinic_visit: '🏥', medication: '💊', personal: '📝' };

/** One calendar item that came from the clinic (or a medicine dose), with its source badge. */
function SyncedRow({ item, petLabel, onOpen }: { item: CalendarItem; petLabel?: string; onOpen?: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={onOpen}
      disabled={!onOpen}
      accessibilityRole={onOpen ? 'button' : undefined}
      accessibilityLabel={`${item.badge}: ${item.title}${item.time ? ` at ${item.time}` : ''}`}
      style={({ pressed }) => [styles.eventCard, pressed && onOpen ? styles.pressedSoft : null]}
    >
      <View style={styles.activityTile}>
        <Text style={styles.activityEmoji}>{SOURCE_EMOJI[item.source]}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={styles.eventTopRow}>
          <Text style={styles.eventTitle} numberOfLines={2}>{item.title}</Text>
          {!!item.time && <Text style={styles.taskTime}>{item.time}</Text>}
        </View>
        <View style={styles.eventMetaRow}>
          <View style={styles.eventTagPill}>
            <Text style={styles.eventTagText}>{item.badge}</Text>
          </View>
          {!!petLabel && <Text style={styles.eventPetText}>{petLabel}</Text>}
        </View>
        {!!item.detail && <Text style={styles.eventNotes}>{item.detail}</Text>}
      </View>
    </Pressable>
  );
}

export default function ScheduleScreen() {
  const styles = useStyles(makeStyles);
  const { colors, tile } = useTheme();
  const [activeTab, setActiveTab] = useState<TabMode>('calendar');
  const { pets, activePetId, setActivePetId, tasksOn, completedMap, toggleTask: storeToggleTask, events, setEvents, reminders, setReminders, clinicReminders, visits, dosesFor } = useData();
  const router = useRouter();
  // The schedule follows the pet chosen anywhere in the app; "All pets" is a view of this screen only.
  const [showAll, setShowAll] = useState(false);
  const selectedPetId = showAll ? 'all' : activePetId;
  const setSelectedPetId = (id: string) => {
    setShowAll(id === 'all');
    if (id !== 'all') setActivePetId(id);
  };
  const [selectedDate, setSelectedDate] = useState<Date>(new Date(TODAY_DATE));

  // Modal states
  const [petPickerOpen, setPetPickerOpen] = useState(false);
  const [calendarModalOpen, setCalendarModalOpen] = useState(false);
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [reminderModalOpen, setReminderModalOpen] = useState(false);

  const clinicRemindersShown = clinicReminders.some((r) => selectedPetId === 'all' || r.petId === selectedPetId);

  // Animations for segmented pill, tab content transition, and task progress bar
  const [segWidth, setSegWidth] = useState(212);
  const segSlide = useRef(new Animated.Value(0)).current;
  const tabFade = useRef(new Animated.Value(1)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;

  const switchTab = (next: TabMode) => {
    if (next === activeTab) return;
    setActiveTab(next);
    Animated.spring(segSlide, {
      toValue: next === 'calendar' ? 0 : 1,
      tension: 130,
      friction: 14,
      useNativeDriver: true,
    }).start();

    tabFade.setValue(0.35);
    Animated.timing(tabFade, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const onSegLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) setSegWidth(w);
  };

  const selectedDateKey = toDateKey(selectedDate);
  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);
  const activePet = pets.find((p) => p.id === selectedPetId);

  const visibleTasks = useMemo(
    () => tasksOn(selectedPetId, selectedDate).slice().sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time)),
    [tasksOn, selectedPetId, selectedDate]
  );

  const completedCount = useMemo(
    () => visibleTasks.filter((t) => completedMap[`${selectedDateKey}-${t.id}`]).length,
    [visibleTasks, completedMap, selectedDateKey]
  );

  const progressRatio = visibleTasks.length > 0 ? completedCount / visibleTasks.length : 0;

  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: progressRatio,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [progressRatio, progressAnim]);

  const visibleEvents = useMemo(
    () =>
      events.filter(
        (ev) =>
          ev.dateKey === selectedDateKey && (selectedPetId === 'all' || ev.petId === selectedPetId)
      ),
    [events, selectedDateKey, selectedPetId]
  );

  // Everything on the calendar from every source: clinic follow-ups, vaccines due, visits, today's medicines, own events.
  const feed = useMemo(
    () =>
      calendarItems(
        {
          visits,
          clinicReminders,
          events: events.map((ev) => ({ id: ev.id, petId: ev.petId, dateKey: ev.dateKey, time: ev.time, title: getActivityType(ev.type).label, completed: ev.completed })),
          dosesToday: Object.fromEntries(pets.map((p) => [p.id, dosesFor(p.id)])),
          todayKey: toDateKey(TODAY_DATE),
        },
        selectedPetId
      ),
    [visits, clinicReminders, events, pets, dosesFor, selectedPetId]
  );
  const markedDays = useMemo(() => daysWithItems(feed), [feed]);
  const syncedOnDay = useMemo(() => itemsOn(feed, selectedDateKey).filter((i) => i.source !== 'personal'), [feed, selectedDateKey]);

  const visibleReminders = useMemo(
    () =>
      reminders.filter((r) => selectedPetId === 'all' || r.petId === selectedPetId),
    [reminders, selectedPetId]
  );

  const toggleTask = (taskId: string) => {
    storeToggleTask(taskId, selectedDateKey);
  };

  const handleAddEvent = (eventData: Omit<ScheduleEvent, 'id'>, alsoCreateReminder: boolean) => {
    const id = `ev-${Date.now()}`;
    setEvents((prev) => [{ ...eventData, id }, ...prev]);

    if (alsoCreateReminder) {
      const act = getActivityType(eventData.type);
      const p = pets.find((x) => x.id === eventData.petId) ?? pets[0];
      setReminders((prev) => [
        {
          id: `rem-${Date.now()}`,
          type: eventData.type,
          petId: eventData.petId,
          repeat: 'Never',
          dateLabel: eventData.dateLabel,
          time: eventData.time,
          message: `Time to ${act.defaultAction} ${p.name} ${act.emoji}`,
          active: true,
        },
        ...prev,
      ]);
    }
  };

  const handleAddReminder = (remData: Omit<ScheduleReminder, 'id'>) => {
    setReminders((prev) => [{ ...remData, id: `rem-${Date.now()}` }, ...prev]);
  };

  const toggleReminderActive = (id: string) => {
    setReminders((prev) => prev.map((r) => (r.id === id ? { ...r, active: !r.active } : r)));
  };

  const deleteReminder = (id: string) => {
    setReminders((prev) => prev.filter((r) => r.id !== id));
  };

  const toggleEventCompleted = (id: string) => {
    setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, completed: !e.completed } : e)));
  };

  const pillInnerWidth = Math.max((segWidth - 8) / 2, 80);
  const slideTranslateX = segSlide.interpolate({
    inputRange: [0, 1],
    outputRange: [0, pillInnerWidth],
  });

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <PawPrints />

      {/* ---------- Top Header Bar (Paw Pet Picker | Calendar/Reminders Pill | + Button) ---------- */}
      <View style={styles.topBar}>
        {/* Upper-left Paw Icon Button -> Choose Pet */}
        <Pressable
          onPress={() => setPetPickerOpen(true)}
          style={({ pressed }) => [styles.pawBtn, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Choose pet"
        >
          <View style={styles.pawInnerRing}>
            <Ionicons name="paw" size={20} color={colors.text} />
          </View>
          <View style={styles.petBadgeCorner}>
            <Text style={styles.petBadgeEmoji}>{activePet ? activePet.emoji : '✨'}</Text>
          </View>
        </Pressable>

        {/* Center Segmented Toggle: Calendar | Reminders */}
        <View style={styles.segmentTrack} onLayout={onSegLayout}>
          <Animated.View
            style={[
              styles.segmentThumb,
              {
                width: pillInnerWidth,
                transform: [{ translateX: slideTranslateX }],
              },
            ]}
          />
          <Pressable style={styles.segmentBtn} onPress={() => switchTab('calendar')} accessibilityRole="tab" accessibilityState={{ selected: activeTab === 'calendar' }}>
            <Text style={[styles.segmentText, activeTab === 'calendar' && styles.segmentTextActive]}>
              Calendar
            </Text>
          </Pressable>
          <Pressable style={styles.segmentBtn} onPress={() => switchTab('reminders')} accessibilityRole="tab" accessibilityState={{ selected: activeTab === 'reminders' }}>
            <Text style={[styles.segmentText, activeTab === 'reminders' && styles.segmentTextActive]}>
              Reminders
            </Text>
          </Pressable>
        </View>

        {/* Upper-right Add (+) Button */}
        <Pressable
          onPress={() => (activeTab === 'calendar' ? setEventModalOpen(true) : setReminderModalOpen(true))}
          style={({ pressed }) => [styles.plusBtn, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={activeTab === 'calendar' ? 'Add event' : 'Add reminder'}
        >
          <Ionicons name="add" size={24} color={colors.onPrimary} />
        </Pressable>
      </View>

      {/* Active Pet indicator chip */}
      <View style={styles.activePetBanner}>
        <Pressable
          onPress={() => setPetPickerOpen(true)}
          hitSlop={6}
          style={({ pressed }) => [styles.activePetChip, pressed && { opacity: 0.8 }]}
          accessibilityRole="button"
          accessibilityLabel={`${activePet ? `${activePet.name}'s schedule` : 'All pets'}. Choose pet`}
        >
          <Text style={styles.activePetChipText}>
            {activePet ? `${activePet.emoji}  ${activePet.name}'s schedule` : '🐾  All pets schedule'}
          </Text>
          <Ionicons name="chevron-down" size={14} color={colors.muted} />
        </Pressable>
      </View>

      {/* ---------- Main Tab Content ---------- */}
      <Animated.View style={{ flex: 1, opacity: tabFade }}>
        {activeTab === 'calendar' ? (
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Month Header + Week Switcher */}
            <FadeIn>
              <View style={styles.monthHeader}>
                <Pressable
                  onPress={() => setCalendarModalOpen(true)}
                  style={({ pressed }) => [pressed && { opacity: 0.75 }]}
                >
                  <Text style={styles.monthTitle}>{formatMonthYear(selectedDate)}</Text>
                </Pressable>
                <Pressable
                  onPress={() => setCalendarModalOpen(true)}
                  style={({ pressed }) => [styles.calIconBtn, pressed && styles.pressed]}
                  accessibilityLabel="Open full calendar"
                >
                  <Ionicons name="calendar-outline" size={20} color={colors.text} />
                </Pressable>
              </View>

              {/* 7-Day Date Strip */}
              <View style={styles.weekRow}>
                {weekDates.map((d) => {
                  const isSelected = isSameDay(d, selectedDate);
                  const marked = markedDays.has(toDateKey(d));
                  return (
                    <Pressable
                      key={toDateKey(d)}
                      onPress={() => setSelectedDate(new Date(d))}
                      style={styles.dayCol}
                      accessibilityRole="button"
                      accessibilityLabel={`${d.toDateString()}${marked ? ', has items' : ''}`}
                    >
                      <Text style={[styles.dayLetter, isSelected && styles.dayLetterActive]}>
                        {DAY_LETTERS[d.getDay()]}
                      </Text>
                      <View style={[styles.dayCircle, isSelected && styles.dayCircleActive]}>
                        <Text style={[styles.dayNum, isSelected && styles.dayNumActive]}>
                          {d.getDate()}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.dayDot,
                          marked && !isSelected && styles.dayDotToday,
                          marked && isSelected && styles.dayDotSelected,
                        ]}
                      />
                    </Pressable>
                  );
                })}
              </View>
            </FadeIn>

            {/* ---------- Tasks Section ---------- */}
            <FadeIn delay={70}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionHeading}>Tasks</Text>
                <View
                  style={[
                    styles.counterPill,
                    completedCount === visibleTasks.length && visibleTasks.length > 0 && styles.counterPillDone,
                  ]}
                >
                  <Text
                    style={[
                      styles.counterText,
                      completedCount === visibleTasks.length && visibleTasks.length > 0 && styles.counterTextDone,
                    ]}
                  >
                    {completedCount === visibleTasks.length && visibleTasks.length > 0 ? '🎉 ' : ''}
                    {completedCount}/{visibleTasks.length}
                  </Text>
                </View>
              </View>

              {/* Smooth animated progress bar */}
              <View style={styles.progressTrack}>
                <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
              </View>

              {/* Elevated 3D Tasks Card */}
              <View style={styles.tasksCard}>
                {visibleTasks.length === 0 && (
                  <Text style={[styles.emptyEventText, { padding: 14 }]}>No routine tasks on this day.</Text>
                )}
                {visibleTasks.map((task, idx) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    checked={!!completedMap[`${selectedDateKey}-${task.id}`]}
                    showPetTag={selectedPetId === 'all'}
                    isLast={idx === visibleTasks.length - 1}
                    onToggle={() => toggleTask(task.id)}
                  />
                ))}
              </View>
            </FadeIn>

            {/* ---------- Synced from the clinic (and today's medicines) ---------- */}
            {syncedOnDay.length > 0 && (
              <FadeIn delay={100}>
                <View style={[styles.sectionHeaderRow, { marginTop: 22 }]}>
                  <Text style={styles.sectionHeading}>From your clinic</Text>
                  <Text style={styles.eventCountText}>{syncedOnDay.length} on this day</Text>
                </View>
                <View style={{ gap: 10 }}>
                  {syncedOnDay.map((item) => (
                    <SyncedRow
                      key={item.id}
                      item={item}
                      petLabel={selectedPetId === 'all' ? pets.find((p) => p.id === item.petId)?.name : undefined}
                      onOpen={item.visitId ? () => router.push(`/visits/${item.visitId}`) : undefined}
                    />
                  ))}
                </View>
              </FadeIn>
            )}

            {/* ---------- Events Section ---------- */}
            <FadeIn delay={130}>
              <View style={[styles.sectionHeaderRow, { marginTop: 22 }]}>
                <Text style={styles.sectionHeading}>Events</Text>
                {visibleEvents.length > 0 && (
                  <Text style={styles.eventCountText}>{visibleEvents.length} planned</Text>
                )}
              </View>

              {visibleEvents.length === 0 ? (
                <Pressable
                  onPress={() => setEventModalOpen(true)}
                  style={({ pressed }) => [styles.emptyEventCard, pressed && styles.pressedSoft]}
                >
                  <View style={styles.emptyEventIcon}>
                    <Ionicons name="calendar-outline" size={20} color={colors.text} />
                  </View>
                  <Text style={styles.emptyEventText}>Nothing planned — add an event with +</Text>
                </Pressable>
              ) : (
                <View style={{ gap: 12 }}>
                  {visibleEvents.map((ev) => {
                    const act = getActivityType(ev.type);
                    const p = pets.find((x) => x.id === ev.petId);
                    return (
                      <Pressable
                        key={ev.id}
                        onPress={() => toggleEventCompleted(ev.id)}
                        style={({ pressed }) => [styles.eventCard, pressed && styles.pressedSoft]}
                      >
                        <View style={[styles.activityTile, { backgroundColor: tile(act.bg) }]}>
                          <Text style={styles.activityEmoji}>{act.emoji}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={styles.eventTopRow}>
                            <Text style={[styles.eventTitle, ev.completed && styles.taskTitleDone]}>
                              {act.label}
                            </Text>
                            <Text style={styles.taskTime}>{ev.time}</Text>
                          </View>
                          <View style={styles.eventMetaRow}>
                            {p && (
                              <Text style={styles.eventPetText}>
                                {p.emoji} {p.name}
                              </Text>
                            )}
                            {ev.completed && (
                              <View style={styles.doneBadge}>
                                <Text style={styles.doneBadgeText}>✓ Completed</Text>
                              </View>
                            )}
                            {ev.hasPhoto && <Text style={styles.eventPetText}>📸 Photo</Text>}
                          </View>
                          {!!ev.notes && <Text style={styles.eventNotes}>{ev.notes}</Text>}
                          {!!ev.additionalInfo && (
                            <Text style={styles.eventExtra}>ℹ️ {ev.additionalInfo}</Text>
                          )}
                          {ev.tags.length > 0 && (
                            <View style={styles.eventTagsWrap}>
                              {ev.tags.map((tag) => (
                                <View key={tag} style={styles.eventTagPill}>
                                  <Text style={styles.eventTagText}>{tag}</Text>
                                </View>
                              ))}
                            </View>
                          )}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </FadeIn>
          </ScrollView>
        ) : (
          /* ---------- Reminders Tab ---------- */
          <ScrollView contentContainerStyle={styles.remindersScroll} showsVerticalScrollIndicator={false}>
            {clinicRemindersShown && (
              <FadeIn>
                <View style={[styles.clinicRemCard, { marginBottom: 14 }]}>
                  <Text style={styles.sectionHeading}>From your clinic</Text>
                  <ClinicReminderRows petId={selectedPetId} showClinic />
                </View>
              </FadeIn>
            )}
            {visibleReminders.length === 0 ? (
              <FadeIn>
                <View style={styles.emptyRemindersWrap}>
                  <FloatingBell />
                  <Text style={styles.emptyRemTitle}>{clinicRemindersShown ? 'No reminders of your own yet' : 'No reminders yet'}</Text>
                  <Text style={styles.emptyRemSub}>
                    Add one for walks, grooming or anything you want a nudge for.
                  </Text>
                  <Pressable
                    onPress={() => setReminderModalOpen(true)}
                    style={({ pressed }) => [styles.addRemBtn, pressed && styles.pressed]}
                  >
                    <Ionicons name="add-circle-outline" size={20} color={colors.onPrimary} />
                    <Text style={styles.addRemBtnText}>Add reminder</Text>
                  </Pressable>
                </View>
              </FadeIn>
            ) : (
              <View style={{ gap: 12 }}>
                {visibleReminders.map((rem) => {
                  const act = getActivityType(rem.type);
                  const p = pets.find((x) => x.id === rem.petId);
                  return (
                    <FadeIn key={rem.id}>
                      <View style={[styles.reminderCard, !rem.active && { opacity: 0.65 }]}>
                        <View style={[styles.activityTile, { backgroundColor: tile(act.bg) }]}>
                          <Text style={styles.activityEmoji}>{act.emoji}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={styles.remTopRow}>
                            <Text style={styles.eventTitle}>{act.label}</Text>
                            {p && (
                              <View style={styles.miniPetPill}>
                                <Text style={styles.miniPetText}>
                                  {p.emoji} {p.name}
                                </Text>
                              </View>
                            )}
                          </View>
                          <Text style={styles.remMessage}>{rem.message}</Text>
                          <View style={styles.remMetaRow}>
                            <Text style={styles.remMetaText}>
                              ⏰ {rem.dateLabel} · {rem.time}
                            </Text>
                            {rem.repeat !== 'Never' && (
                              <View style={styles.repeatPill}>
                                <Text style={styles.repeatPillText}>🔁 {rem.repeat}</Text>
                              </View>
                            )}
                          </View>
                        </View>
                        <View style={styles.remActions}>
                          <Switch
                            value={rem.active}
                            onValueChange={() => toggleReminderActive(rem.id)}
                            trackColor={{ false: colors.line, true: colors.sage }}
                            thumbColor="#FFFFFF"
                          />
                          <Pressable
                            onPress={() => deleteReminder(rem.id)}
                            hitSlop={8}
                            style={{ marginTop: 6 }}
                          >
                            <Ionicons name="trash-outline" size={16} color={colors.muted} />
                          </Pressable>
                        </View>
                      </View>
                    </FadeIn>
                  );
                })}
              </View>
            )}
          </ScrollView>
        )}
      </Animated.View>

      {/* ---------- Modals ---------- */}
      <PetPickerModal
        visible={petPickerOpen}
        selectedPetId={selectedPetId}
        onSelect={setSelectedPetId}
        onClose={() => setPetPickerOpen(false)}
      />

      <CalendarPickerModal
        visible={calendarModalOpen}
        selectedDate={selectedDate}
        markedDays={markedDays}
        title="Calendar"
        onSelectDate={(d) => setSelectedDate(d)}
        onClose={() => setCalendarModalOpen(false)}
      />

      <NewEventModal
        visible={eventModalOpen}
        defaultPetId={selectedPetId}
        selectedDate={selectedDate}
        onSave={handleAddEvent}
        onClose={() => setEventModalOpen(false)}
      />

      <AddReminderModal
        visible={reminderModalOpen}
        defaultPetId={selectedPetId}
        onSave={handleAddReminder}
        onClose={() => setReminderModalOpen(false)}
      />
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },

  // Top Header Bar
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'android' ? 10 : 6,
    paddingBottom: 8,
    gap: 12,
  },
  pawBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.caramel,
    borderBottomWidth: 3,
    borderBottomColor: colors.tan,
    ...shadow,
  },
  pawInnerRing: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.bgSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  petBadgeCorner: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.caramel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  petBadgeEmoji: { fontSize: 10 },

  segmentTrack: {
    flex: 1,
    maxWidth: 240,
    height: 48,
    borderRadius: 999,
    backgroundColor: colors.bgSoft,
    padding: 4,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    ...shadow,
    shadowOpacity: 0.08,
  },
  segmentThumb: {
    position: 'absolute',
    left: 4,
    top: 4,
    bottom: 4,
    borderRadius: 999,
    backgroundColor: colors.primary,
    ...shadow,
    shadowOpacity: 0.16,
  },
  segmentBtn: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.muted,
  },
  segmentTextActive: {
    color: colors.onPrimary,
    fontWeight: '800',
  },

  plusBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 3,
    borderBottomColor: colors.primaryEdge,
    ...shadow,
  },

  activePetBanner: {
    alignItems: 'center',
    marginBottom: 4,
  },
  activePetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 32,
    backgroundColor: colors.bgSoft,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
  },
  activePetChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.text,
  },

  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 110,
  },

  // Month & Week Strip
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  monthTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.2,
  },
  calIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    borderBottomWidth: 2.5,
    ...shadow,
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderRadius: 22,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: colors.line,
    borderBottomWidth: 3,
    marginBottom: 20,
    ...shadow,
  },
  dayCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  dayLetter: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
  },
  dayLetterActive: {
    color: colors.text,
    fontWeight: '800',
  },
  dayCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleActive: {
    backgroundColor: colors.primary,
    borderBottomWidth: 2.5,
    borderBottomColor: colors.primaryEdge,
    ...shadow,
    shadowOpacity: 0.2,
  },
  dayNum: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  dayNumActive: {
    color: colors.onPrimary,
    fontWeight: '800',
  },
  dayDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: 'transparent',
  },
  dayDotToday: {
    backgroundColor: colors.terracotta,
  },
  dayDotSelected: {
    backgroundColor: colors.caramel,
  },

  // Tasks Section
  clinicRemCard: { backgroundColor: colors.card, borderRadius: 18, padding: 16, gap: 6 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  sectionHeading: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
  },
  counterPill: {
    backgroundColor: colors.bgSoft,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
  },
  counterPillDone: {
    backgroundColor: colors.sageSoft,
    borderColor: colors.sage,
  },
  counterText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.text,
  },
  counterTextDone: {
    color: colors.sageDark,
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: colors.bgSoft,
    overflow: 'hidden',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: colors.sage,
  },
  tasksCard: {
    backgroundColor: colors.card,
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderWidth: 1.5,
    borderColor: colors.caramel,
    borderBottomWidth: 4,
    borderBottomColor: colors.line,
    ...shadow,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    gap: 12,
  },
  taskDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.tan,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgSoft,
  },
  checkboxChecked: {
    backgroundColor: '#3E8E41',
    borderColor: '#2E6E30',
  },
  activityTile: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.tileBorder,
    borderBottomWidth: 2.5,
    borderBottomColor: colors.line,
  },
  activityTileDone: {
    opacity: 0.65,
    borderColor: colors.line,
  },
  activityEmoji: { fontSize: 19 },
  taskMiddle: { flex: 1 },
  taskTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  titleStrikeWrap: {
    position: 'relative',
    justifyContent: 'center',
    flexShrink: 1,
  },
  darkStrikeLine: {
    position: 'absolute',
    left: -2,
    right: -2,
    height: 2.2,
    borderRadius: 2,
    backgroundColor: colors.strike,
  },
  taskTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
    flexShrink: 1,
  },
  taskTitleDone: {
    color: colors.doneText,
  },
  taskSub: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.muted,
    marginTop: 2,
  },
  taskSubDone: {
    color: colors.doneMuted,
    opacity: 0.85,
  },
  taskTime: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.muted,
  },
  taskTimeDone: {
    color: colors.doneMuted,
    opacity: 0.7,
  },
  miniPetPill: {
    backgroundColor: colors.bgSoft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  miniPetText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text,
  },

  // Events Section
  eventCountText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.muted,
  },
  emptyEventCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 22,
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderStyle: 'dashed',
    ...shadow,
    shadowOpacity: 0.06,
  },
  emptyEventIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.bgSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyEventText: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '700',
    color: colors.muted,
  },
  eventCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 22,
    padding: 15,
    borderWidth: 1,
    borderColor: colors.line,
    borderBottomWidth: 3.5,
    ...shadow,
  },
  eventTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eventTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
  },
  eventMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  eventPetText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.muted,
  },
  doneBadge: {
    backgroundColor: colors.sageSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  doneBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.sageDark,
  },
  eventNotes: {
    fontSize: 13.5,
    color: colors.text,
    marginTop: 6,
    lineHeight: 19,
  },
  eventExtra: {
    fontSize: 12.5,
    color: colors.muted,
    marginTop: 4,
    fontWeight: '600',
  },
  eventTagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  eventTagPill: {
    backgroundColor: colors.sageSoft,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  eventTagText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.sageDark,
  },

  // Reminders Tab
  remindersScroll: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 110,
  },
  emptyRemindersWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 84,
    paddingHorizontal: 24,
  },
  bellMedallion: {
    width: 82,
    height: 82,
    borderRadius: 28,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.caramel,
    borderBottomWidth: 5,
    borderBottomColor: colors.line,
    marginBottom: 20,
    ...shadow,
    shadowOpacity: 0.16,
  },
  bellEmoji: { fontSize: 38 },
  emptyRemTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'center',
  },
  emptyRemSub: {
    fontSize: 15,
    color: colors.muted,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 22,
    fontWeight: '600',
    maxWidth: 280,
  },
  addRemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: 24,
    paddingVertical: 14,
    marginTop: 24,
    borderBottomWidth: 3.5,
    borderBottomColor: colors.primaryEdge,
    ...shadow,
  },
  addRemBtnText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  reminderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 22,
    padding: 15,
    borderWidth: 1,
    borderColor: colors.line,
    borderBottomWidth: 3.5,
    ...shadow,
  },
  remTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  remMessage: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
    marginTop: 4,
  },
  remMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  remMetaText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
  },
  repeatPill: {
    backgroundColor: colors.bgSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  repeatPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text,
  },
  remActions: {
    alignItems: 'center',
  },

  pressed: { opacity: 0.85, transform: [{ scale: 0.94 }] },
  pressedSoft: { opacity: 0.88, transform: [{ scale: 0.985 }] },
});
