/**
 * Navratna — Attendance Screen
 * Monthly calendar view showing check-in/out times and attendance summary.
 */
import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { Header } from '../../components';
import { profileApi, type AttendanceRecord } from '../../services/profileApi';
import type { RootStackParamList } from '../../navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

type DayStatus = 'present' | 'absent' | 'late' | 'holiday' | 'future';

interface DayRecord {
    day: number;
    status: DayStatus;
    checkIn?: string;
    checkOut?: string;
}

const WEEK_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const STATUS_COLOR: Record<DayStatus, string> = {
    present: Colors.success,
    absent: Colors.error,
    late: Colors.warning,
    holiday: Colors.gray300,
    future: 'transparent',
};

const STATUS_BG: Record<DayStatus, string> = {
    present: '#E8F5E9',
    absent: '#FFEBEE',
    late: '#FFF8E1',
    holiday: Colors.gray100,
    future: 'transparent',
};

/** Maps an API AttendanceRecord to a DayRecord for the calendar. */
function mapRecord(r: AttendanceRecord, day: number, isToday: boolean): DayRecord {
    let status: DayStatus = r.status === 'holiday' ? 'holiday' : r.status;
    if (isToday && !r.checkInAt) status = 'future'; // treat today without check-in as upcoming
    const fmt = (iso?: string) =>
        iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : undefined;
    return { day, status, checkIn: fmt(r.checkInAt), checkOut: fmt(r.checkOutAt) };
}

export function AttendanceScreen() {
    const navigation = useNavigation<Nav>();
    const insets = useSafeAreaInsets();

    const now = new Date();
    const [year, setYear] = useState(now.getFullYear());
    const [monthIndex, setMonthIndex] = useState(now.getMonth()); // 0-based
    const [records, setRecords] = useState<AttendanceRecord[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedDay, setSelectedDay] = useState<DayRecord | null>(null);

    const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    const monthLabel = new Date(year, monthIndex, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

    const fetchAttendance = useCallback(async () => {
        setLoading(true);
        try {
            const res = await profileApi.getAttendance(monthKey);
            setRecords(res.data);
        } catch { /* offline */ }
        finally { setLoading(false); }
    }, [monthKey]);

    useEffect(() => { fetchAttendance(); }, [fetchAttendance]);

    // Build DayRecord[] for every calendar day of the month
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const today = now.toISOString().split('T')[0];
    const dayRecords: DayRecord[] = Array.from({ length: daysInMonth }, (_, i) => {
        const day = i + 1;
        const dateStr = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const api = records.find((r) => r.attendDate.startsWith(dateStr));
        if (api) return mapRecord(api, day, dateStr === today);
        if (dateStr > today) return { day, status: 'future' };
        return { day, status: 'absent' }; // past day with no record = absent
    });

    // First day of week offset for the current month
    const firstDayOfWeek = new Date(year, monthIndex, 1).getDay();

    const present = dayRecords.filter((d) => d.status === 'present').length;
    const absent = dayRecords.filter((d) => d.status === 'absent').length;
    const late = dayRecords.filter((d) => d.status === 'late').length;
    const workingDays = dayRecords.filter((d) => d.status !== 'holiday' && d.status !== 'future').length;

    const goBack = () => {
        if (monthIndex === 0) { setYear(y => y - 1); setMonthIndex(11); }
        else setMonthIndex(m => m - 1);
    };
    const goForward = () => {
        const isCurrentMonth = year === now.getFullYear() && monthIndex === now.getMonth();
        if (isCurrentMonth) return;
        if (monthIndex === 11) { setYear(y => y + 1); setMonthIndex(0); }
        else setMonthIndex(m => m + 1);
    };

    return (
        <View style={styles.container}>
            <Header title="Attendance" onBack={() => navigation.goBack()} />

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + Spacing['3xl'] }]}
            >
                {/* Month nav */}
                <View style={styles.monthNav}>
                    <TouchableOpacity style={styles.monthArrow} onPress={goBack}>
                        <Ionicons name="chevron-back" size={20} color={Colors.textSecondary} />
                    </TouchableOpacity>
                    <Text style={styles.monthLabel}>{monthLabel}</Text>
                    <TouchableOpacity
                        style={styles.monthArrow}
                        onPress={goForward}
                        disabled={year === now.getFullYear() && monthIndex === now.getMonth()}
                    >
                        <Ionicons
                            name="chevron-forward"
                            size={20}
                            color={(year === now.getFullYear() && monthIndex === now.getMonth()) ? Colors.gray300 : Colors.textSecondary}
                        />
                    </TouchableOpacity>
                </View>

                {loading && <ActivityIndicator color={Colors.primary} style={{ marginBottom: Spacing.md }} />}

                {/* Summary pills */}
                <View style={styles.summaryRow}>
                    <SummaryPill value={present} label="Present" color={Colors.success} bg="#E8F5E9" />
                    <SummaryPill value={absent} label="Absent" color={Colors.error} bg="#FFEBEE" />
                    <SummaryPill value={late} label="Late" color={Colors.warning} bg="#FFF8E1" />
                    <SummaryPill value={workingDays} label="Working" color={Colors.primary} bg={Colors.primarySoft} />
                </View>

                {/* Calendar */}
                <View style={styles.calendarCard}>
                    {/* Weekday headers */}
                    <View style={styles.weekRow}>
                        {WEEK_DAYS.map((d) => (
                            <Text key={d} style={styles.weekDay}>{d}</Text>
                        ))}
                    </View>

                    {/* Day grid */}
                    <View style={styles.daysGrid}>
                        {/* Empty cells for offset */}
                        {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                            <View key={`empty-${i}`} style={styles.dayCell} />
                        ))}

                        {dayRecords.map((record) => {
                            const isSelected = selectedDay?.day === record.day;
                            const todayNum = new Date().getDate();
                            const isToday = record.day === todayNum &&
                                monthIndex === now.getMonth() && year === now.getFullYear();
                            return (
                                <TouchableOpacity
                                    key={record.day}
                                    style={[
                                        styles.dayCell,
                                        { backgroundColor: STATUS_BG[record.status] },
                                        isSelected && styles.dayCellSelected,
                                        record.status === 'future' && styles.dayCellFuture,
                                    ]}
                                    onPress={() => record.status !== 'future' && setSelectedDay(record)}
                                    activeOpacity={record.status === 'future' ? 1 : 0.7}
                                >
                                    <Text
                                        style={[
                                            styles.dayNumber,
                                            { color: record.status === 'future' ? Colors.gray300 : STATUS_COLOR[record.status] },
                                            isSelected && styles.dayNumberSelected,
                                            isToday && styles.dayNumberToday,
                                        ]}
                                    >
                                        {record.day}
                                    </Text>
                                    {record.status !== 'future' && record.status !== 'holiday' && (
                                        <View style={[styles.statusDot, { backgroundColor: STATUS_COLOR[record.status] }]} />
                                    )}
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    {/* Legend */}
                    <View style={styles.legend}>
                        <LegendItem color={Colors.success} label="Present" />
                        <LegendItem color={Colors.warning} label="Late" />
                        <LegendItem color={Colors.error} label="Absent" />
                        <LegendItem color={Colors.gray300} label="Holiday" />
                    </View>
                </View>

                {/* Selected day detail */}
                {selectedDay && selectedDay.status !== 'future' && (
                    <View style={styles.detailCard}>
                        <Text style={styles.detailTitle}>
                            {new Date(year, monthIndex, selectedDay.day).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
                        </Text>
                        <View style={styles.detailStatusRow}>
                            <View style={[styles.detailStatusBadge, { backgroundColor: STATUS_BG[selectedDay.status] }]}>
                                <Text style={[styles.detailStatusText, { color: STATUS_COLOR[selectedDay.status] }]}>
                                    {selectedDay.status.charAt(0).toUpperCase() + selectedDay.status.slice(1)}
                                </Text>
                            </View>
                        </View>

                        {(selectedDay.checkIn || selectedDay.checkOut) && (
                            <View style={styles.timeRow}>
                                <TimeBlock label="Check In" time={selectedDay.checkIn ?? '—'} icon="log-in-outline" color={Colors.success} />
                                <View style={styles.timeDivider} />
                                <TimeBlock
                                    label="Check Out"
                                    time={selectedDay.checkOut ?? 'Not yet'}
                                    icon="log-out-outline"
                                    color={selectedDay.checkOut ? Colors.error : Colors.gray400}
                                />
                            </View>
                        )}

                        {selectedDay.status === 'absent' && (
                            <View style={styles.absentNote}>
                                <Ionicons name="alert-circle-outline" size={16} color={Colors.error} />
                                <Text style={styles.absentNoteText}>No check-in recorded for this day.</Text>
                            </View>
                        )}

                        {selectedDay.status === 'holiday' && (
                            <View style={styles.holidayNote}>
                                <Ionicons name="sunny-outline" size={16} color={Colors.gray400} />
                                <Text style={styles.holidayNoteText}>Public holiday / weekly off.</Text>
                            </View>
                        )}
                    </View>
                )}
            </ScrollView>
        </View>
    );
}

function SummaryPill({ value, label, color, bg }: { value: number; label: string; color: string; bg: string }) {
    return (
        <View style={[styles.summaryPill, { backgroundColor: bg }]}>
            <Text style={[styles.summaryValue, { color }]}>{value}</Text>
            <Text style={[styles.summaryLabel, { color }]}>{label}</Text>
        </View>
    );
}

function LegendItem({ color, label }: { color: string; label: string }) {
    return (
        <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: color }]} />
            <Text style={styles.legendLabel}>{label}</Text>
        </View>
    );
}

function TimeBlock({ label, time, icon, color }: { label: string; time: string; icon: string; color: string }) {
    return (
        <View style={styles.timeBlock}>
            <Ionicons name={icon as any} size={18} color={color} />
            <Text style={styles.timeLabel}>{label}</Text>
            <Text style={[styles.timeValue, { color }]}>{time}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.backgroundSecondary },
    scrollContent: { paddingHorizontal: Spacing.lg },

    monthNav: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: Spacing.md,
        paddingTop: Spacing.sm,
    },
    monthArrow: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: Colors.white,
        justifyContent: 'center',
        alignItems: 'center',
        ...Shadows.sm,
    },
    monthLabel: { ...Typography.h4, color: Colors.textPrimary },

    summaryRow: {
        flexDirection: 'row',
        gap: Spacing.sm,
        marginBottom: Spacing.lg,
    },
    summaryPill: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: Spacing.md,
        borderRadius: BorderRadius.lg,
        gap: 2,
    },
    summaryValue: { ...Typography.h4 },
    summaryLabel: { ...Typography.caption, fontWeight: '500' },

    calendarCard: {
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        padding: Spacing.lg,
        marginBottom: Spacing.lg,
        ...Shadows.sm,
    },
    weekRow: {
        flexDirection: 'row',
        marginBottom: Spacing.sm,
    },
    weekDay: {
        flex: 1,
        textAlign: 'center',
        ...Typography.caption,
        color: Colors.textTertiary,
        fontWeight: '600',
    },
    daysGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    dayCell: {
        width: '14.28%',
        aspectRatio: 1,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: BorderRadius.sm,
        marginBottom: 4,
        gap: 2,
    },
    dayCellSelected: {
        borderWidth: 2,
        borderColor: Colors.primary,
    },
    dayCellFuture: {
        opacity: 0.4,
    },
    dayNumber: {
        ...Typography.caption,
        fontWeight: '600',
        fontSize: 13,
    },
    dayNumberSelected: {
        color: Colors.primary,
    },
    dayNumberToday: {
        fontWeight: '800',
    },
    statusDot: {
        width: 4,
        height: 4,
        borderRadius: 2,
    },

    legend: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: Spacing.lg,
        marginTop: Spacing.md,
        paddingTop: Spacing.md,
        borderTopWidth: 1,
        borderTopColor: Colors.border,
    },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    legendDot: { width: 8, height: 8, borderRadius: 4 },
    legendLabel: { ...Typography.caption, color: Colors.textTertiary },

    detailCard: {
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        padding: Spacing.xl,
        ...Shadows.sm,
    },
    detailTitle: { ...Typography.h4, color: Colors.textPrimary, marginBottom: Spacing.sm },
    detailStatusRow: { marginBottom: Spacing.lg },
    detailStatusBadge: {
        alignSelf: 'flex-start',
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.xs,
        borderRadius: BorderRadius.full,
    },
    detailStatusText: { ...Typography.label, fontWeight: '600' },

    timeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.backgroundSecondary,
        borderRadius: BorderRadius.lg,
        padding: Spacing.lg,
    },
    timeBlock: { flex: 1, alignItems: 'center', gap: 4 },
    timeDivider: { width: 1, height: 48, backgroundColor: Colors.border },
    timeLabel: { ...Typography.caption, color: Colors.textTertiary },
    timeValue: { ...Typography.label, fontWeight: '700' },

    absentNote: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.sm,
        backgroundColor: '#FFEBEE',
        borderRadius: BorderRadius.lg,
        padding: Spacing.md,
    },
    absentNoteText: { ...Typography.bodySmall, color: Colors.error },

    holidayNote: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.sm,
        backgroundColor: Colors.gray100,
        borderRadius: BorderRadius.lg,
        padding: Spacing.md,
    },
    holidayNoteText: { ...Typography.bodySmall, color: Colors.textTertiary },
});
