import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from './BrandText';
import { shadow } from '../pawfolio';
import { Palette, useStyles, useTheme } from '../theme';

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

// Today's real date (midnight)
export const TODAY_DATE = (() => {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
})();

export function formatShortDate(d: Date): string {
  return `${MONTH_SHORT[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function formatMonthYear(d: Date): string {
  return `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
}

export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

type Cell = {
  date: Date;
  inMonth: boolean;
};

function buildMonthCells(year: number, month: number): Cell[] {
  const firstDay = new Date(year, month, 1);
  const startWeekday = firstDay.getDay(); // 0 = Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();

  const cells: Cell[] = [];

  // Leading days from previous month
  for (let i = startWeekday - 1; i >= 0; i--) {
    cells.push({
      date: new Date(year, month - 1, prevMonthDays - i),
      inMonth: false,
    });
  }

  // Current month days
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      date: new Date(year, month, d),
      inMonth: true,
    });
  }

  // Trailing days to complete 6 rows (42 cells) for consistent height
  let nextDay = 1;
  while (cells.length < 42) {
    cells.push({
      date: new Date(year, month + 1, nextDay++),
      inMonth: false,
    });
  }

  return cells;
}

export function CalendarPickerModal({
  visible,
  selectedDate,
  title = 'Calendar',
  disablePastDates = false,
  markedDays,
  onSelectDate,
  onClose,
}: {
  /** Days (YYYY-MM-DD) that have calendar items: they get a dot. */
  markedDays?: ReadonlySet<string>;
  visible: boolean;
  selectedDate: Date;
  title?: string;
  disablePastDates?: boolean;
  onSelectDate: (date: Date) => void;
  onClose: () => void;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const [viewYear, setViewYear] = useState(selectedDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(selectedDate.getMonth());
  const slideAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setViewYear(selectedDate.getFullYear());
      setViewMonth(selectedDate.getMonth());
      slideAnim.setValue(0);
      Animated.spring(slideAnim, {
        toValue: 1,
        tension: 110,
        friction: 13,
        useNativeDriver: true,
      }).start();
    }
  }, [visible, selectedDate, slideAnim]);

  const cells = useMemo(() => buildMonthCells(viewYear, viewMonth), [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    setViewYear(TODAY_DATE.getFullYear());
    setViewMonth(TODAY_DATE.getMonth());
    onSelectDate(new Date(TODAY_DATE));
    onClose();
  };

  const todayMidnight = new Date(
    TODAY_DATE.getFullYear(),
    TODAY_DATE.getMonth(),
    TODAY_DATE.getDate()
  ).getTime();

  const translateY = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [40, 0],
  });

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable onPress={(e) => e.stopPropagation()}>
          <Animated.View
            style={[
              styles.sheet,
              { opacity: slideAnim, transform: [{ translateY }] },
            ]}
          >
            {/* Grabber bar */}
            <View style={styles.grabber} />

            {/* Top Header: X | Calendar | Today */}
            <View style={styles.headerRow}>
              <Pressable
                onPress={onClose}
                style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
                accessibilityLabel="Close calendar"
              >
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>

              <Text style={styles.headerTitle}>{title}</Text>

              <Pressable
                onPress={handleJumpToday}
                style={({ pressed }) => [styles.todayPill, pressed && styles.pressed]}
              >
                <Text style={styles.todayPillText}>Today</Text>
              </Pressable>
            </View>

            {/* Month Switcher: < November 2026 > */}
            <View style={styles.monthRow}>
              <Pressable
                onPress={goPrevMonth}
                style={({ pressed }) => [styles.navBtn, pressed && styles.pressed]}
                accessibilityLabel="Previous month"
              >
                <Ionicons name="chevron-back" size={20} color={colors.text} />
              </Pressable>

              <Text style={styles.monthLabel}>
                {MONTH_NAMES[viewMonth]} {viewYear}
              </Text>

              <Pressable
                onPress={goNextMonth}
                style={({ pressed }) => [styles.navBtn, pressed && styles.pressed]}
                accessibilityLabel="Next month"
              >
                <Ionicons name="chevron-forward" size={20} color={colors.text} />
              </Pressable>
            </View>

            {/* Weekday Header */}
            <View style={styles.weekdayRow}>
              {WEEKDAYS.map((day) => (
                <Text key={day} style={styles.weekdayText}>
                  {day}
                </Text>
              ))}
            </View>

            {/* 7x6 Month Grid */}
            <View style={styles.grid}>
              {cells.map((cell, idx) => {
                const isSelected = isSameDay(cell.date, selectedDate);
                const isToday = isSameDay(cell.date, TODAY_DATE);
                const isPast = disablePastDates && cell.date.getTime() < todayMidnight;

                return (
                  <Pressable
                    key={`${cell.date.getTime()}-${idx}`}
                    disabled={isPast}
                    onPress={() => {
                      onSelectDate(new Date(cell.date));
                      onClose();
                    }}
                    style={styles.cellSlot}
                  >
                    <View
                      style={[
                        styles.cellCircle,
                        isToday && !isSelected && styles.cellCircleToday,
                        isSelected && styles.cellCircleSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.cellText,
                          !cell.inMonth && styles.cellTextOutside,
                          isPast && styles.cellTextPast,
                          isToday && !isSelected && styles.cellTextToday,
                          isSelected && styles.cellTextSelected,
                        ]}
                      >
                        {cell.date.getDate()}
                      </Text>
                    </View>
                    <View style={[styles.cellDot, markedDays?.has(toDateKey(cell.date)) && styles.cellDotOn]} />
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.backdrop,
    justifyContent: 'flex-end',
    paddingHorizontal: 10,
    paddingBottom: Platform.OS === 'ios' ? 24 : 12,
  },
  sheet: {
    backgroundColor: colors.card,
    borderRadius: 28,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 20,
    borderWidth: 1.5,
    borderColor: colors.caramel,
    borderBottomWidth: 4,
    borderBottomColor: colors.line,
    ...shadow,
    shadowOpacity: 0.2,
    elevation: 10,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: colors.line,
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.bgSoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
  },
  todayPill: {
    backgroundColor: colors.bgSoft,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.caramel,
  },
  todayPillText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: colors.text,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors.bgSoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  monthLabel: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
  },
  weekdayRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  weekdayText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '800',
    color: colors.muted,
    letterSpacing: 0.4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cellSlot: {
    width: '14.2857%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  cellDot: { width: 5, height: 5, borderRadius: 2.5, marginTop: 2, backgroundColor: 'transparent' },
  cellDotOn: { backgroundColor: colors.terracotta },
  cellCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellCircleToday: {
    backgroundColor: colors.bgSoft,
    borderWidth: 1.5,
    borderColor: colors.caramel,
  },
  cellCircleSelected: {
    backgroundColor: colors.primary,
    borderBottomWidth: 2.5,
    borderBottomColor: colors.primaryEdge,
    ...shadow,
    shadowOpacity: 0.18,
  },
  cellText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  cellTextOutside: {
    color: colors.muted,
    opacity: 0.4,
  },
  cellTextPast: {
    color: colors.muted,
    opacity: 0.3,
  },
  cellTextToday: {
    color: colors.text,
    fontWeight: '800',
  },
  cellTextSelected: {
    color: colors.onPrimary,
    fontWeight: '800',
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.94 }] },
});
