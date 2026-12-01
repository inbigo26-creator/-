import React, { useState, useMemo } from 'react';
import { TypingRecord, StudentAuth } from '../types';
import { getMonthNumber, parseStudentIdInfo, normalizeDepartment, resolveStudentGradeAndDept } from '../data';
import { 
  Award, TrendingUp, BarChart2, CheckCircle, Users, Lightbulb, 
  Settings, HelpCircle, Flame, Calendar, Trophy, AlertCircle, 
  ChevronRight, RefreshCw, Star, Info, UserCheck, ShieldAlert,
  Search, Lock, Unlock, Copy, Check, FileSpreadsheet, Download, Printer
} from 'lucide-react';
import { exportIntegratedAnalyticsWorkbook } from '../utils/excelExport';
import { ClassCertPrintSection } from './ClassCertPrintSection';

interface TeacherAnalyticsProps {
  authDb: StudentAuth[];
  englishDb: TypingRecord[];
  koreanDb: TypingRecord[];
  onShowSettings: () => void;
  spreadsheetId: string;
  mvpLocks?: {[month: string]: boolean};
  onToggleMvpLock?: (month: string, currentWinners: any[]) => void;
  frozenMvpWinners?: {[month: string]: any[]};
}

type ActiveTab = 'achievement' | 'class_rankings' | 'monthly_snacks' | 'final_awards' | 'growth_trends' | 'integrated_stats';

const isExcludedStudentName = (name: string): boolean => {
  if (!name) return false;
  const n = name.trim();
  return n.includes('(자퇴)') || n.includes('(위탁)') || n.includes('*');
};

interface Winner {
  studentId: string;
  name: string;
  grade: string;
  department: string;
  value: number;
  comparedMonth?: string;
  prevSpeed?: number;
  currentSpeed?: number;
}

// 🔴 LEVEL STANDARD DEFINITIONS
// Korean: 1급 >= 350, 2급 >= 250, 3급 >= 150
// English: 1급 >= 200, 2급 >= 150, 3급 >= 100
// Points mapped: 3 = 1급, 2 = 2급, 1 = 3급, 0 = 미달

function getKoreanLevelPoints(speed: number): number {
  if (speed >= 350) return 3;
  if (speed >= 250) return 2;
  if (speed >= 150) return 1;
  return 0;
}

function getEnglishLevelPoints(speed: number): number {
  if (speed >= 200) return 3;
  if (speed >= 150) return 2;
  if (speed >= 100) return 1;
  return 0;
}

function getLevelName(points: number): string {
  if (points === 3) return '1급';
  if (points === 2) return '2급';
  if (points === 1) return '3급';
  return '미달';
}

function getLevelColorBadge(points: number): string {
  if (points === 3) return 'bg-rose-100 text-rose-700 border-rose-200';
  if (points === 2) return 'bg-amber-100 text-amber-700 border-amber-200';
  if (points === 1) return 'bg-emerald-100 text-emerald-700 border-emerald-200';
  return 'bg-stone-105 text-stone-500 border-stone-200';
}

const cleanStudentId = (id: string) => String(id || '').trim().replace(/[^0-9A-Za-z]/g, '');

const isDeptMatch = (dbDept: string, targetDept: string) => {
  if (!dbDept || !targetDept) return false;
  return normalizeDepartment(dbDept) === normalizeDepartment(targetDept);
};

export function TeacherAnalytics({ 
  authDb, 
  englishDb, 
  koreanDb, 
  onShowSettings,
  spreadsheetId,
  mvpLocks = {},
  onToggleMvpLock,
  frozenMvpWinners = {}
}: TeacherAnalyticsProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('integrated_stats');
  const [selectedMonth, setSelectedMonth] = useState<string>('6월');

  // Bottom student grid lookup filters
  const [filterGrade, setFilterGrade] = useState<string>('all');
  const [filterDept, setFilterDept] = useState<string>('all');
  const [filterMonth, setFilterMonth] = useState<string>('all');
  const [filterLevel, setFilterLevel] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Monthly certified student roster (sorted by studentId ascending)
  const [selectedCertRosterMonth, setSelectedCertRosterMonth] = useState<string>('5월');
  const [certRosterMode, setCertRosterMode] = useState<'final' | 'upgrade'>('final');
  const [copiedRoster, setCopiedRoster] = useState<boolean>(false);
  const [excelDownloaded, setExcelDownloaded] = useState<boolean>(false);

  // Unified student base list (to prevent omissions, we union authDb + raw record student IDs)
  const students = useMemo(() => {
    const studentMap = new Map<string, { studentId: string; name: string; department: string; grade: string }>();

    // Add from authDb
    authDb.forEach(s => {
      const info = parseStudentIdInfo(s.studentId);
      studentMap.set(s.studentId, {
        studentId: s.studentId,
        name: s.name,
        department: normalizeDepartment(info.department),
        grade: info.grade
      });
    });

    // Merge English records
    englishDb.forEach(r => {
      if (!studentMap.has(r.studentId)) {
        const info = parseStudentIdInfo(r.studentId);
        studentMap.set(r.studentId, {
          studentId: r.studentId,
          name: r.name,
          department: normalizeDepartment(r.department || info.department),
          grade: r.grade || info.grade
        });
      }
    });

    // Merge Korean records
    koreanDb.forEach(r => {
      if (!studentMap.has(r.studentId)) {
        const info = parseStudentIdInfo(r.studentId);
        studentMap.set(r.studentId, {
          studentId: r.studentId,
          name: r.name,
          department: normalizeDepartment(r.department || info.department),
          grade: r.grade || info.grade
        });
      }
    });

    return Array.from(studentMap.values());
  }, [authDb, englishDb, koreanDb]);

  // Months lists sorted chronologically (5월~10월 총 6개월 챌린지 기준 보장)
  const sortedMonths = useMemo(() => {
    const baseChallengeMonths = ['5월', '6월', '7월', '8월', '9월', '10월'];
    const dbMonths = Array.from(new Set([...englishDb.map(r => r.month), ...koreanDb.map(r => r.month)]))
      .filter(Boolean);
    const combined = Array.from(new Set([...baseChallengeMonths, ...dbMonths]));
    return combined.sort((a, b) => getMonthNumber(a) - getMonthNumber(b));
  }, [englishDb, koreanDb]);

  // Automatically select a valid month if the initial '6월' doesn't exist
  React.useEffect(() => {
    if (sortedMonths.length > 0 && !sortedMonths.includes(selectedMonth)) {
      setSelectedMonth(sortedMonths[0]);
    }
    if (sortedMonths.length > 0 && !sortedMonths.includes(selectedCertRosterMonth)) {
      setSelectedCertRosterMonth(sortedMonths[0]);
    }
  }, [sortedMonths, selectedMonth, selectedCertRosterMonth]);

  // 📋 1. CERTIFICATE CALCULATION MATRIX PER STUDENT
  // Evaluates every student's latest English and Korean speed & level
  const studentCertificates = useMemo(() => {
    return students.map(s => {
      const isExcluded = isExcludedStudentName(s.name);
      
      // Find latest English speed
      const sEng = englishDb.filter(r => cleanStudentId(r.studentId) === cleanStudentId(s.studentId))
        .sort((a,b) => getMonthNumber(a.month) - getMonthNumber(b.month));
      const engSpeed = sEng.length > 0 ? sEng[sEng.length - 1].speed : 0;
      const maxEngSpeed = sEng.length > 0 ? Math.max(...sEng.map(r => r.speed), 0) : 0;
      
      // Find latest Korean speed
      const sKor = koreanDb.filter(r => cleanStudentId(r.studentId) === cleanStudentId(s.studentId))
        .sort((a,b) => getMonthNumber(a.month) - getMonthNumber(b.month));
      const korSpeed = sKor.length > 0 ? sKor[sKor.length - 1].speed : 0;
      const maxKorSpeed = sKor.length > 0 ? Math.max(...sKor.map(r => r.speed), 0) : 0;

      const korPoints = getKoreanLevelPoints(maxKorSpeed);
      const engPoints = getEnglishLevelPoints(maxEngSpeed);
      // Final Certified Level is governed by the lower denominator
      const finalPoints = Math.min(korPoints, engPoints);

      // Determine month of achieving this level
      let levelAchievedMonth = '-';
      if (finalPoints > 0 && !isExcluded) {
        for (const m of sortedMonths) {
          // English speed in or before month m
          const engRecsUpToM = sEng.filter(r => getMonthNumber(r.month) <= getMonthNumber(m));
          const engSpeedAtM = engRecsUpToM.length > 0 ? Math.max(...engRecsUpToM.map(r => r.speed)) : 0;
          
          // Korean speed in or before month m
          const korRecsUpToM = sKor.filter(r => getMonthNumber(r.month) <= getMonthNumber(m));
          const korSpeedAtM = korRecsUpToM.length > 0 ? Math.max(...korRecsUpToM.map(r => r.speed)) : 0;
          
          const ep = getEnglishLevelPoints(engSpeedAtM);
          const kp = getKoreanLevelPoints(korSpeedAtM);
          
          if (Math.min(ep, kp) >= finalPoints) {
            levelAchievedMonth = m;
            break;
          }
        }
      }

      return {
        ...s,
        korSpeed,
        engSpeed,
        maxKorSpeed,
        maxEngSpeed,
        korPoints,
        engPoints,
        finalPoints,
        isCertified: finalPoints > 0 && !isExcluded,
        levelAchievedMonth,
        isExcluded
      };
    });
  }, [students, englishDb, koreanDb, sortedMonths]);

  const availableDepts = useMemo(() => {
    const rawDepts = studentCertificates.map(s => s.department).filter(Boolean);
    const normalized = rawDepts.map(d => normalizeDepartment(d));
    return Array.from(new Set(normalized));
  }, [studentCertificates]);

  const availableAchievementMonths = useMemo(() => {
    const monthsSet = new Set<string>();
    studentCertificates.forEach(s => {
      if (s.levelAchievedMonth && s.levelAchievedMonth !== '-') {
        monthsSet.add(s.levelAchievedMonth);
      }
    });
    return Array.from(monthsSet).sort((a,b) => getMonthNumber(a) - getMonthNumber(b));
  }, [studentCertificates]);

  // Filtered student list for bottom grid (sorted by full studentId ascending)
  const filteredStudents = useMemo(() => {
    return studentCertificates
      .filter(s => {
        if (filterGrade !== 'all') {
          const sGradeNum = String(s.grade || '').replace(/[^0-9]/g, '');
          const targetGradeNum = String(filterGrade).replace(/[^0-9]/g, '');
          if (sGradeNum !== targetGradeNum) return false;
        }
        if (filterDept !== 'all' && !isDeptMatch(s.department, filterDept)) return false;
        if (filterMonth !== 'all') {
          if (filterMonth === '미달') {
            if (s.levelAchievedMonth !== '-') return false;
          } else {
            if (s.levelAchievedMonth !== filterMonth) return false;
          }
        }
        if (filterLevel !== 'all') {
          // finalPoints matches level (3 = 1급, 2 = 2급, 1 = 3급, 0 = 미달)
          if (filterLevel === '1' && s.finalPoints !== 3) return false;
          if (filterLevel === '2' && s.finalPoints !== 2) return false;
          if (filterLevel === '3' && s.finalPoints !== 1) return false;
          if (filterLevel === '0' && s.finalPoints !== 0) return false;
        }
        if (searchQuery.trim() !== '') {
          const q = searchQuery.toLowerCase();
          const matchesName = s.name.toLowerCase().includes(q);
          const matchesId = s.studentId.includes(q);
          if (!matchesName && !matchesId) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const numA = parseInt(cleanStudentId(a.studentId), 10);
        const numB = parseInt(cleanStudentId(b.studentId), 10);
        if (!isNaN(numA) && !isNaN(numB) && numA !== numB) return numA - numB;
        return a.studentId.localeCompare(b.studentId, undefined, { numeric: true });
      });
  }, [studentCertificates, filterGrade, filterDept, filterMonth, filterLevel, searchQuery]);

  // 📋 Monthly certified roster (by month, sorted by full studentId ascending)
  const monthlyCertifiedRoster = useMemo(() => {
    const finalMap: Record<string, { studentId: string; name: string; grade: string; department: string; points: number; statusTag: string }[]> = {};
    const upgradeMap: Record<string, { studentId: string; name: string; grade: string; department: string; points: number; statusTag: string }[]> = {};

    sortedMonths.forEach(m => {
      finalMap[m] = [];
      upgradeMap[m] = [];
    });

    const validStudents = studentCertificates.filter(s => !s.isExcluded);

    validStudents.forEach(s => {
      // 1) Final achieved month roster
      if (s.finalPoints > 0 && s.levelAchievedMonth !== '-' && finalMap[s.levelAchievedMonth]) {
        finalMap[s.levelAchievedMonth].push({
          studentId: s.studentId,
          name: s.name,
          grade: s.grade,
          department: s.department,
          points: s.finalPoints,
          statusTag: `${getLevelName(s.finalPoints)} 달성`
        });
      }

      // 2) Monthly newly achieved / upgraded roster
      const cleanId = cleanStudentId(s.studentId);
      const sEng = englishDb.filter(r => cleanStudentId(r.studentId) === cleanId);
      const sKor = koreanDb.filter(r => cleanStudentId(r.studentId) === cleanId);
      let prevPts = 0;

      sortedMonths.forEach(m => {
        const mNum = getMonthNumber(m);
        const engSpeedAtM = sEng
          .filter(r => getMonthNumber(r.month) <= mNum)
          .reduce((max, r) => Math.max(max, r.speed), 0);
        const korSpeedAtM = sKor
          .filter(r => getMonthNumber(r.month) <= mNum)
          .reduce((max, r) => Math.max(max, r.speed), 0);

        const ptsAtM = Math.min(getEnglishLevelPoints(engSpeedAtM), getKoreanLevelPoints(korSpeedAtM));
        if (ptsAtM > prevPts) {
          upgradeMap[m].push({
            studentId: s.studentId,
            name: s.name,
            grade: s.grade,
            department: s.department,
            points: ptsAtM,
            statusTag: prevPts === 0 ? `${getLevelName(ptsAtM)} 신규` : `${getLevelName(ptsAtM)} 승급`
          });
          prevPts = ptsAtM;
        }
      });
    });

    const sortByStudentIdAsc = (list: { studentId: string }[]) =>
      list.sort((a, b) => {
        const numA = parseInt(cleanStudentId(a.studentId), 10);
        const numB = parseInt(cleanStudentId(b.studentId), 10);
        if (!isNaN(numA) && !isNaN(numB) && numA !== numB) return numA - numB;
        return a.studentId.localeCompare(b.studentId, undefined, { numeric: true });
      });

    sortedMonths.forEach(m => {
      sortByStudentIdAsc(finalMap[m]);
      sortByStudentIdAsc(upgradeMap[m]);
    });

    return { final: finalMap, upgrade: upgradeMap };
  }, [studentCertificates, englishDb, koreanDb, sortedMonths]);

  // 🔍 Name mismatch detection across Korean, English, and Auth sheets (sorted by studentId ascending)
  const nameMismatchList = useMemo(() => {
    const idSet = new Set<string>();
    const rawIdByClean = new Map<string, string>();

    authDb.forEach(a => {
      const cid = cleanStudentId(a.studentId);
      if (cid) {
        idSet.add(cid);
        if (!rawIdByClean.has(cid)) rawIdByClean.set(cid, a.studentId);
      }
    });
    englishDb.forEach(r => {
      const cid = cleanStudentId(r.studentId);
      if (cid) {
        idSet.add(cid);
        if (!rawIdByClean.has(cid)) rawIdByClean.set(cid, r.studentId);
      }
    });
    koreanDb.forEach(r => {
      const cid = cleanStudentId(r.studentId);
      if (cid) {
        idSet.add(cid);
        if (!rawIdByClean.has(cid)) rawIdByClean.set(cid, r.studentId);
      }
    });

    const mismatches: {
      studentId: string;
      grade: string;
      department: string;
      authName: string;
      engNames: string[];
      korNames: string[];
      mismatchReason: string;
      hasExclusionDiff: boolean;
    }[] = [];

    idSet.forEach(cid => {
      const rawId = rawIdByClean.get(cid) || cid;
      const authRec = authDb.find(a => cleanStudentId(a.studentId) === cid);
      const authName = authRec ? (authRec.name || '').trim() : '';

      const sEng = englishDb
        .filter(r => cleanStudentId(r.studentId) === cid)
        .sort((a, b) => getMonthNumber(a.month) - getMonthNumber(b.month));
      const sKor = koreanDb
        .filter(r => cleanStudentId(r.studentId) === cid)
        .sort((a, b) => getMonthNumber(a.month) - getMonthNumber(b.month));

      const engNames = Array.from(new Set(sEng.map(r => (r.name || '').trim()).filter(Boolean)));
      const korNames = Array.from(new Set(sKor.map(r => (r.name || '').trim()).filter(Boolean)));

      const engLatest = engNames.length > 0 ? engNames[engNames.length - 1] : '';
      const korLatest = korNames.length > 0 ? korNames[korNames.length - 1] : '';

      const hasBothSubjects = engNames.length > 0 && korNames.length > 0;
      const subjectNamesDiffer =
        hasBothSubjects &&
        (engLatest !== korLatest || engNames.join('|') !== korNames.join('|'));

      const authDiffersFromEng = Boolean(authName && engLatest && authName !== engLatest);
      const authDiffersFromKor = Boolean(authName && korLatest && authName !== korLatest);
      const internalEngDiff = engNames.length > 1;
      const internalKorDiff = korNames.length > 1;

      if (subjectNamesDiffer || authDiffersFromEng || authDiffersFromKor || internalEngDiff || internalKorDiff) {
        const allPresentNames = [authName, ...engNames, ...korNames].filter(Boolean);
        const excludedCount = allPresentNames.filter(n => isExcludedStudentName(n)).length;
        const hasExclusionDiff = excludedCount > 0 && excludedCount < allPresentNames.length;

        let mismatchReason = '';
        if (hasExclusionDiff && subjectNamesDiffer) {
          mismatchReason = '한글·영어 (위탁/자퇴) 표기 불일치';
        } else if (subjectNamesDiffer) {
          mismatchReason = '한글·영어 이름 불일치';
        } else if (authDiffersFromEng || authDiffersFromKor) {
          mismatchReason = '학생명단(auth)과 이름 불일치';
        } else {
          mismatchReason = '동일 과목 내 월별 이름 변경';
        }

        const info = parseStudentIdInfo(rawId);
        const resolved = resolveStudentGradeAndDept(rawId, info.grade, info.department);

        mismatches.push({
          studentId: rawId,
          grade: resolved.grade,
          department: resolved.department,
          authName,
          engNames,
          korNames,
          mismatchReason,
          hasExclusionDiff
        });
      }
    });

    return mismatches.sort((a, b) => {
      const numA = parseInt(cleanStudentId(a.studentId), 10);
      const numB = parseInt(cleanStudentId(b.studentId), 10);
      if (!isNaN(numA) && !isNaN(numB) && numA !== numB) return numA - numB;
      return a.studentId.localeCompare(b.studentId, undefined, { numeric: true });
    });
  }, [authDb, englishDb, koreanDb]);

  // Calculation of May (도입월) certificate status specifically based on May speed
  // to avoid students disappearing from May stats when they improve in subsequent months.
  const mayStats = useMemo(() => {
    const validStudents = studentCertificates.filter(s => !s.isExcluded);
    let num1 = 0; // 1급 (points = 3)
    let num2 = 0; // 2급 (points = 2)
    let num3 = 0; // 3급 (points = 1)
    let certifiedCount = 0;

    validStudents.forEach(s => {
      // Find May English speed specifically
      const sEng = englishDb.filter(r => cleanStudentId(r.studentId) === cleanStudentId(s.studentId) && r.month === '5월');
      const engSpeedVal = sEng.length > 0 ? Math.max(...sEng.map(r => r.speed), 0) : 0;

      // Find May Korean speed specifically
      const sKor = koreanDb.filter(r => cleanStudentId(r.studentId) === cleanStudentId(s.studentId) && r.month === '5월');
      const korSpeedVal = sKor.length > 0 ? Math.max(...sKor.map(r => r.speed), 0) : 0;

      const ep = getEnglishLevelPoints(engSpeedVal);
      const kp = getKoreanLevelPoints(korSpeedVal);
      const pts = Math.min(ep, kp);

      if (pts === 3) num1++;
      else if (pts === 2) num2++;
      else if (pts === 1) num3++;
      
      if (pts > 0) {
        certifiedCount++;
      }
    });

    return {
      num1,
      num2,
      num3,
      certifiedCount,
      totalCount: validStudents.length
    };
  }, [studentCertificates, englishDb, koreanDb]);

  // Calculation of certificate status for EACH month in sortedMonths up to that month (cumulative)
  const allMonthsStats = useMemo(() => {
    const validStudents = studentCertificates.filter(s => !s.isExcluded);
    const stats: {[month: string]: { num1: number; num2: number; num3: number; certifiedCount: number; totalCount: number }} = {};

    sortedMonths.forEach(m => {
      let num1 = 0; // 1급 (points = 3)
      let num2 = 0; // 2급 (points = 2)
      let num3 = 0; // 3급 (points = 1)
      let certifiedCount = 0;

      validStudents.forEach(s => {
        // Find English speed up to month m specifically
        const sEng = englishDb.filter(r => cleanStudentId(r.studentId) === cleanStudentId(s.studentId) && getMonthNumber(r.month) <= getMonthNumber(m));
        const engSpeedVal = sEng.length > 0 ? Math.max(...sEng.map(r => r.speed), 0) : 0;

        // Find Korean speed up to month m specifically
        const sKor = koreanDb.filter(r => cleanStudentId(r.studentId) === cleanStudentId(s.studentId) && getMonthNumber(r.month) <= getMonthNumber(m));
        const korSpeedVal = sKor.length > 0 ? Math.max(...sKor.map(r => r.speed), 0) : 0;

        const ep = getEnglishLevelPoints(engSpeedVal);
        const kp = getKoreanLevelPoints(korSpeedVal);
        const pts = Math.min(ep, kp);

        if (pts === 3) num1++;
        else if (pts === 2) num2++;
        else if (pts === 1) num3++;
        
        if (pts > 0) {
          certifiedCount++;
        }
      });

      stats[m] = {
        num1,
        num2,
        num3,
        certifiedCount,
        totalCount: validStudents.length
      };
    });

    return stats;
  }, [studentCertificates, englishDb, koreanDb, sortedMonths]);

  // 🟠 AGGREGATES: SCHOOL, GRADE AND DEPARTMENT STATISTICS
  const aggregateStats = useMemo(() => {
    const validStudents = studentCertificates.filter(s => !s.isExcluded);
    const totalCount = validStudents.length;
    const certifiedCount = validStudents.filter(s => s.isCertified).length;
    const certRate = totalCount > 0 ? parseFloat(((certifiedCount / totalCount) * 100).toFixed(1)) : 0;

    // School level counts
    const level1Count = validStudents.filter(s => s.finalPoints === 3).length;
    const level2Count = validStudents.filter(s => s.finalPoints === 2).length;
    const level3Count = validStudents.filter(s => s.finalPoints === 1).length;
    const failCount = totalCount - certifiedCount;

    // Averages (using maximum speeds and excluding 0/결시 students)
    const korActiveStudents = validStudents.filter(s => s.maxKorSpeed > 0);
    const engActiveStudents = validStudents.filter(s => s.maxEngSpeed > 0);
    const avgKor = korActiveStudents.length > 0 ? Math.round(korActiveStudents.reduce((sum, s) => sum + s.maxKorSpeed, 0) / korActiveStudents.length) : 0;
    const avgEng = engActiveStudents.length > 0 ? Math.round(engActiveStudents.reduce((sum, s) => sum + s.maxEngSpeed, 0) / engActiveStudents.length) : 0;

    // Grade comparison
    const grades = ['1', '2', '3'];
    const gradeStats = grades.map(g => {
      const list = validStudents.filter(s => {
        const sGradeNum = String(s.grade || '').replace(/[^0-9]/g, '');
        const targetGradeNum = String(g).replace(/[^0-9]/g, '');
        return sGradeNum === targetGradeNum;
      });
      const total = list.length;
      const certified = list.filter(s => s.isCertified).length;
      const actualRate = total > 0 ? parseFloat(((certified / total) * 100).toFixed(1)) : 0;

      const korActive = list.filter(s => s.maxKorSpeed > 0);
      const engActive = list.filter(s => s.maxEngSpeed > 0);
      const korSpeedAvg = korActive.length > 0 ? Math.round(korActive.reduce((sum, s) => sum + s.maxKorSpeed, 0) / korActive.length) : 0;
      const engSpeedAvg = engActive.length > 0 ? Math.round(engActive.reduce((sum, s) => sum + s.maxEngSpeed, 0) / engActive.length) : 0;

      return { grade: g, total, certified, rate: actualRate, korSpeedAvg, engSpeedAvg };
    });

    // Department comparison
    const depts = Array.from(new Set(validStudents.map(s => {
      if (s.department.includes('항공')) return '항공서비스';
      if (s.department.includes('부사관')) return '부사관경영';
      if (s.department.includes('SNS') || s.department.includes('sns')) return 'SNS마케팅';
      if (s.department.includes('콘텐츠') || s.department.includes('컨텐츠')) return '콘텐츠디자인';
      return s.department;
    }))).filter(Boolean) as string[];
    const deptStats = depts.map(d => {
      const list = validStudents.filter(s => isDeptMatch(s.department, d));
      const total = list.length;
      const certified = list.filter(s => s.isCertified).length;
      const rate = total > 0 ? parseFloat(((certified / total) * 100).toFixed(1)) : 0;

      const korActive = list.filter(s => s.maxKorSpeed > 0);
      const engActive = list.filter(s => s.maxEngSpeed > 0);
      const korSpeedAvg = korActive.length > 0 ? Math.round(korActive.reduce((sum, s) => sum + s.maxKorSpeed, 0) / korActive.length) : 0;
      const engSpeedAvg = engActive.length > 0 ? Math.round(engActive.reduce((sum, s) => sum + s.maxEngSpeed, 0) / engActive.length) : 0;

      return { department: d, total, certified, rate, korSpeedAvg, engSpeedAvg };
    }).sort((a, b) => b.rate - a.rate); // Sort by certified achievement rate descending

    // 🏆 Class-level Unified rankings: Grade & Dept combinations (3 Grades * 4 Main Departments = 12 combinations)
    const activeGrades = ['1', '2', '3'];
    const activeDepts = ['항공서비스', '부사관경영', 'SNS마케팅', '콘텐츠디자인'];
    const classCombinedStats: {
      grade: string;
      department: string;
      displayName: string;
      total: number;
      korRate: number;
      engRate: number;
      korSpeedAvg: number;
      engSpeedAvg: number;
    }[] = [];

    activeGrades.forEach(g => {
      activeDepts.forEach(d => {
        const list = validStudents.filter(s => {
          const sGradeNum = String(s.grade || '').replace(/[^0-9]/g, '');
          const targetGradeNum = String(g).replace(/[^0-9]/g, '');
          return sGradeNum === targetGradeNum && isDeptMatch(s.department, d);
        });
        const total = list.length;

        const korActive = list.filter(s => s.maxKorSpeed > 0);
        const engActive = list.filter(s => s.maxEngSpeed > 0);
        const korSpeedAvg = korActive.length > 0 ? Math.round(korActive.reduce((sum, s) => sum + s.maxKorSpeed, 0) / korActive.length) : 0;
        const engSpeedAvg = engActive.length > 0 ? Math.round(engActive.reduce((sum, s) => sum + s.maxEngSpeed, 0) / engActive.length) : 0;
        
        // Korean certificate achievement (Level 3+ -> korPoints >= 1)
        const korLevelCount = list.filter(s => s.korPoints >= 1).length;
        // English certificate achievement (Level 3+ -> engPoints >= 1)
        const engLevelCount = list.filter(s => s.engPoints >= 1).length;

        const korRate = total > 0 ? parseFloat(((korLevelCount / total) * 105).toFixed(1)) : 0; // wait, let's keep it (korLevelCount / total) * 100
        const actualKorRate = total > 0 ? parseFloat(((korLevelCount / total) * 100).toFixed(1)) : 0;
        const actualEngRate = total > 0 ? parseFloat(((engLevelCount / total) * 100).toFixed(1)) : 0;

        classCombinedStats.push({
          grade: g,
          department: d,
          displayName: `${g}학년 ${d}`,
          total,
          korRate: actualKorRate,
          engRate: actualEngRate,
          korSpeedAvg,
          engSpeedAvg
        });
      });
    });

    const korRankings = [...classCombinedStats].sort((a, b) => b.korSpeedAvg - a.korSpeedAvg || b.total - a.total);
    const engRankings = [...classCombinedStats].sort((a, b) => b.engSpeedAvg - a.engSpeedAvg || b.total - a.total);

    // ③ FAILURE REASON ANALYTICS (Bottlenecks)
    const fails = validStudents.filter(s => !s.isCertified);
    const totalFails = fails.length;
    
    // Bottleneck 1: English-only fail (Korean is dynamic certified >= 150, but English is < 100)
    const engBottleneckCount = fails.filter(s => s.korPoints > 0 && s.engPoints === 0).length;
    // Bottleneck 2: Korean-only fail (English >= 100, but Korean < 150)
    const korBottleneckCount = fails.filter(s => s.engPoints > 0 && s.korPoints === 0).length;
    // Bottleneck 3: Both languages fail
    const bothBottleneckCount = fails.filter(s => s.korPoints === 0 && s.engPoints === 0).length;

    const engBottleneckRate = totalFails > 0 ? parseFloat(((engBottleneckCount / totalFails) * 100).toFixed(1)) : 0;
    const korBottleneckRate = totalFails > 0 ? parseFloat(((korBottleneckCount / totalFails) * 100).toFixed(1)) : 0;
    const bothBottleneckRate = totalFails > 0 ? parseFloat(((bothBottleneckCount / totalFails) * 100).toFixed(1)) : 0;

    return {
      totalCount,
      certifiedCount,
      certRate,
      avgKor,
      avgEng,
      level1Count,
      level2Count,
      level3Count,
      failCount,
      gradeStats,
      deptStats,
      combinedStats: classCombinedStats,
      korRankings,
      engRankings,
      bottleneck: {
        korCount: korBottleneckCount,
        engCount: engBottleneckCount,
        bothCount: bothBottleneckCount,
        korRate: korBottleneckRate,
        engRate: engBottleneckRate,
        bothRate: bothBottleneckRate,
        totalFails
      }
    };
  }, [studentCertificates]);

  // Category helper for MVP reasons
  const getCategoryFromReason = (reason: string): string => {
    if (reason.includes('한글 최고 속도')) return '한글 최고 속도';
    if (reason.includes('영어 최고 속도')) return '영어 최고 속도';
    if (reason.includes('한글 최고 향상도') || reason.includes('한글 최고 향상')) return '한글 최고 향상도';
    if (reason.includes('영어 최고 향상도') || reason.includes('영어 최고 향상')) return '영어 최고 향상도';
    return '';
  };

  // 🟡 2. MONTHLY SNACK AWARDS ENGINE (CHRONOLOGICAL PREV-EXCLUSION BLACKLIST)
  const monthlyDataHistory = useMemo(() => {
    const historyMap: {
      [month: string]: {
        winners: { 
          studentId: string; 
          name: string; 
          department: string; 
          grade: string; 
          reason: string; 
          value: number;
          comparedMonth?: string;
          prevSpeed?: number;
          currentSpeed?: number;
        }[];
        blacklistAtStart: Set<string>;
        rawCandidates: {
          korSpeed: Winner[];
          engSpeed: Winner[];
          korGrowth: Winner[];
          engGrowth: Winner[];
        };
      };
    } = {};

    const cumulativeSnackWinners = new Set<string>();

    sortedMonths.forEach((month, monthIdx) => {
      // Save blacklist as it stands before selecting this month's winners
      const blacklistToday = new Set(cumulativeSnackWinners);

      const korThisMonth = koreanDb.filter(r => r.month === month);
      const engThisMonth = englishDb.filter(r => r.month === month);

      // 1. Korean Speed candidates
      const rawKorSpeedCandidates = korThisMonth.map(r => {
        const { grade: rGrade, department: rDept } = resolveStudentGradeAndDept(r.studentId, r.grade, r.department);
        return {
          studentId: r.studentId,
          name: r.name,
          grade: rGrade,
          department: rDept,
          value: r.speed
        };
      }).sort((a,b) => b.value - a.value);

      // 2. English Speed candidates
      const rawEngSpeedCandidates = engThisMonth.map(r => {
        const { grade: rGrade, department: rDept } = resolveStudentGradeAndDept(r.studentId, r.grade, r.department);
        return {
          studentId: r.studentId,
          name: r.name,
          grade: rGrade,
          department: rDept,
          value: r.speed
        };
      }).sort((a,b) => b.value - a.value);

      // 3. Korean Growth Candidates: 꾸준히 결시 없이 참석한 학생만 대상 (직전월 결시/미응시 시 제외/0)
      const rawKorGrowthCandidates: Winner[] = [];
      if (monthIdx > 0) {
        const prevCalendarMonth = sortedMonths[monthIdx - 1];
        korThisMonth.forEach(curr => {
          if (curr.speed <= 0) return; // 당월 결시 제외

          // 바로 직전 월의 기록 확인 (중간 결시 없이 연속 응시한 학생만)
          const prevRecord = koreanDb.find(
            r => r.month === prevCalendarMonth && cleanStudentId(r.studentId) === cleanStudentId(curr.studentId)
          );

          // 직전 월에 응시하지 않았거나 0타(결시)인 경우 향상도 대상 제외
          if (!prevRecord || prevRecord.speed <= 0) return;

          const diff = curr.speed - prevRecord.speed;
          if (diff > 0) {
            const { grade: rGrade, department: rDept } = resolveStudentGradeAndDept(curr.studentId, curr.grade, curr.department);
            rawKorGrowthCandidates.push({
              studentId: curr.studentId,
              name: curr.name,
              grade: rGrade,
              department: rDept,
              value: diff,
              comparedMonth: prevRecord.month,
              prevSpeed: prevRecord.speed,
              currentSpeed: curr.speed
            });
          }
        });
      }
      rawKorGrowthCandidates.sort((a,b) => b.value - a.value);

      // 4. English Growth Candidates: 꾸준히 결시 없이 참석한 학생만 대상 (직전월 결시/미응시 시 제외/0)
      const rawEngGrowthCandidates: Winner[] = [];
      if (monthIdx > 0) {
        const prevCalendarMonth = sortedMonths[monthIdx - 1];
        engThisMonth.forEach(curr => {
          if (curr.speed <= 0) return; // 당월 결시 제외

          // 바로 직전 월의 기록 확인 (중간 결시 없이 연속 응시한 학생만)
          const prevRecord = englishDb.find(
            r => r.month === prevCalendarMonth && cleanStudentId(r.studentId) === cleanStudentId(curr.studentId)
          );

          // 직전 월에 응시하지 않았거나 0타(결시)인 경우 향상도 대상 제외
          if (!prevRecord || prevRecord.speed <= 0) return;

          const diff = curr.speed - prevRecord.speed;
          if (diff > 0) {
            const { grade: rGrade, department: rDept } = resolveStudentGradeAndDept(curr.studentId, curr.grade, curr.department);
            rawEngGrowthCandidates.push({
              studentId: curr.studentId,
              name: curr.name,
              grade: rGrade,
              department: rDept,
              value: diff,
              comparedMonth: prevRecord.month,
              prevSpeed: prevRecord.speed,
              currentSpeed: curr.speed
            });
          }
        });
      }
      rawEngGrowthCandidates.sort((a,b) => b.value - a.value);

      // Selection logic prioritizing Top-1 for Speed (Kor/Eng) and Top-1 for Growth (Kor/Eng) per Grade (1, 2, 3)
      // total = up to 12 students. Avoid duplicating any student *within* this month + *across prior months* (on the same category).
      const isLocked = !!mvpLocks[month];
      let selectedWinners: typeof historyMap[string]['winners'] = [];
      const localSelectedSet = new Set<string>();

      if (isLocked && frozenMvpWinners && frozenMvpWinners[month]) {
        selectedWinners = frozenMvpWinners[month];
        selectedWinners.forEach(w => {
          const cleanId = cleanStudentId(w.studentId);
          localSelectedSet.add(cleanId);
          const category = getCategoryFromReason(w.reason);
          if (category) {
            cumulativeSnackWinners.add(cleanId + "_" + category);
          } else {
            cumulativeSnackWinners.add(cleanId + "_한글 최고 속도");
            cumulativeSnackWinners.add(cleanId + "_영어 최고 속도");
            cumulativeSnackWinners.add(cleanId + "_한글 최고 향상도");
            cumulativeSnackWinners.add(cleanId + "_영어 최고 향상도");
          }
        });
      } else {
        const trySelectWinnerForGrade = (list: Winner[], gradeVal: string, reasonTag: string) => {
          for (let i = 0; i < list.length; i++) {
            const s = list[i];
            const cleanId = cleanStudentId(s.studentId);
            const sGradeNum = String(s.grade).replace(/[^0-9]/g, '');
            const targetGradeNum = String(gradeVal).replace(/[^0-9]/g, '');

            if (sGradeNum !== targetGradeNum) continue;
            if (isExcludedStudentName(s.name)) continue;

            // Filter out if they won this specific category in past months or are already selected this month
            if (!cumulativeSnackWinners.has(cleanId + "_" + reasonTag) && !localSelectedSet.has(cleanId)) {
              selectedWinners.push({
                studentId: s.studentId,
                name: s.name,
                department: s.department,
                grade: s.grade,
                reason: `${gradeVal}학년 ${reasonTag}`,
                value: s.value,
                comparedMonth: s.comparedMonth,
                prevSpeed: s.prevSpeed,
                currentSpeed: s.currentSpeed
              });
              localSelectedSet.add(cleanId);
              cumulativeSnackWinners.add(cleanId + "_" + reasonTag);
              break; // selected 1 for this grade & category combination, we are done
            }
          }
        };

        // Select chronologically:
        // A. Korean Speed (학년별 1명씩 = 총 3명)
        ['1', '2', '3'].forEach(g => {
          trySelectWinnerForGrade(rawKorSpeedCandidates, g, '한글 최고 속도');
        });

        // B. English Speed (학년별 1명씩 = 총 3명)
        ['1', '2', '3'].forEach(g => {
          trySelectWinnerForGrade(rawEngSpeedCandidates, g, '영어 최고 속도');
        });

        // C. Korean Growth (6월부터 학년별 1명씩 = 총 3명)
        if (monthIdx > 0) {
          ['1', '2', '3'].forEach(g => {
            trySelectWinnerForGrade(rawKorGrowthCandidates, g, '한글 최고 향상도');
          });
        }

        // D. English Growth (6월부터 학년별 1명씩 = 총 3명)
        if (monthIdx > 0) {
          ['1', '2', '3'].forEach(g => {
            trySelectWinnerForGrade(rawEngGrowthCandidates, g, '영어 최고 향상도');
          });
        }
      }

      historyMap[month] = {
        winners: selectedWinners,
        blacklistAtStart: blacklistToday,
        rawCandidates: {
          korSpeed: rawKorSpeedCandidates,
          engSpeed: rawEngSpeedCandidates,
          korGrowth: rawKorGrowthCandidates,
          engGrowth: rawEngGrowthCandidates
        }
      };
    });

    return historyMap;
  }, [englishDb, koreanDb, sortedMonths, mvpLocks, frozenMvpWinners]);

  // 🟢 3. CUMULATIVE PERIODIC MAIN AWARDS (명예의 전당: 전 기간 5월~10월)
  // 최초 기록: 무조건 5월, 없으면 6월, 없으면 7월... (학생이 최초 응시한 타수 고정)
  // 최고 향상: 꾸준히 결시 없이 참석한 학생만 대상 (중간 결시가 있는 경우 제외)
  const cumulativeFinalAwards = useMemo(() => {
    const studentIds = Array.from(new Set([...englishDb.map(r => r.studentId), ...koreanDb.map(r => r.studentId)]));

    const korSpeeds: { studentId: string; name: string; department: string; grade: string; value: number }[] = [];
    const engSpeeds: typeof korSpeeds = [];
    const korGrowths: { 
      studentId: string; 
      name: string; 
      department: string; 
      grade: string; 
      value: number;
      initialMonth?: string;
      initialSpeed?: number;
      maxSpeed?: number;
    }[] = [];
    const engGrowths: typeof korGrowths = [];

    studentIds.forEach(sid => {
      const cleanId = cleanStudentId(sid);
      const sKor = koreanDb
        .filter(r => cleanStudentId(r.studentId) === cleanId)
        .sort((a,b) => getMonthNumber(a.month) - getMonthNumber(b.month));
      const sEng = englishDb
        .filter(r => cleanStudentId(r.studentId) === cleanId)
        .sort((a,b) => getMonthNumber(a.month) - getMonthNumber(b.month));

      // Korean
      const validKor = sKor.filter(r => r.speed > 0);
      if (validKor.length > 0) {
        const maxVal = Math.max(...validKor.map(r => r.speed));
        const { grade: rGrade, department: rDept } = resolveStudentGradeAndDept(sid, validKor[0].grade, validKor[0].department);

        korSpeeds.push({
          studentId: sid,
          name: validKor[0].name,
          department: rDept,
          grade: rGrade,
          value: maxVal
        });

        // 명예의 전당 최고 향상: 꾸준히 결시 없이 참석한 학생만 대상 (중간에 결시 0타 또는 미응시가 껴있는 경우 제외)
        const hasKorAbsence = sKor.some(r => r.speed <= 0);
        const firstKorIdx = sortedMonths.indexOf(validKor[0].month);
        const lastKorIdx = sortedMonths.indexOf(validKor[validKor.length - 1].month);
        let hasKorGap = false;
        if (firstKorIdx !== -1 && lastKorIdx !== -1) {
          for (let mIdx = firstKorIdx; mIdx <= lastKorIdx; mIdx++) {
            const m = sortedMonths[mIdx];
            const rec = sKor.find(r => r.month === m);
            if (!rec || rec.speed <= 0) {
              hasKorGap = true;
              break;
            }
          }
        }

        if (validKor.length >= 2 && !hasKorAbsence && !hasKorGap) {
          const initialRecord = validKor[0];
          const initialSpeed = initialRecord.speed;
          const maxSpeed = maxVal;
          const improvement = maxSpeed - initialSpeed;
          if (improvement > 0) {
            korGrowths.push({
              studentId: sid,
              name: validKor[0].name,
              department: rDept,
              grade: rGrade,
              value: improvement,
              initialMonth: initialRecord.month,
              initialSpeed,
              maxSpeed
            });
          }
        }
      }

      // English
      const validEng = sEng.filter(r => r.speed > 0);
      if (validEng.length > 0) {
        const maxVal = Math.max(...validEng.map(r => r.speed));
        const { grade: rGrade, department: rDept } = resolveStudentGradeAndDept(sid, validEng[0].grade, validEng[0].department);

        engSpeeds.push({
          studentId: sid,
          name: validEng[0].name,
          department: rDept,
          grade: rGrade,
          value: maxVal
        });

        // 명예의 전당 최고 향상: 꾸준히 결시 없이 참석한 학생만 대상 (중간에 결시 0타 또는 미응시가 껴있는 경우 제외)
        const hasEngAbsence = sEng.some(r => r.speed <= 0);
        const firstEngIdx = sortedMonths.indexOf(validEng[0].month);
        const lastEngIdx = sortedMonths.indexOf(validEng[validEng.length - 1].month);
        let hasEngGap = false;
        if (firstEngIdx !== -1 && lastEngIdx !== -1) {
          for (let mIdx = firstEngIdx; mIdx <= lastEngIdx; mIdx++) {
            const m = sortedMonths[mIdx];
            const rec = sEng.find(r => r.month === m);
            if (!rec || rec.speed <= 0) {
              hasEngGap = true;
              break;
            }
          }
        }

        if (validEng.length >= 2 && !hasEngAbsence && !hasEngGap) {
          const initialRecord = validEng[0];
          const initialSpeed = initialRecord.speed;
          const maxSpeed = maxVal;
          const improvement = maxSpeed - initialSpeed;
          if (improvement > 0) {
            engGrowths.push({
              studentId: sid,
              name: validEng[0].name,
              department: rDept,
              grade: rGrade,
              value: improvement,
              initialMonth: initialRecord.month,
              initialSpeed,
              maxSpeed
            });
          }
        }
      }
    });

    const getTopPerGrade = (list: any[]) => {
      const result: any[] = [];
      const grades = ['1', '2', '3'];
      grades.forEach(g => {
        const sortedForGrade = list
          .filter(s => {
            const sGradeNum = String(s.grade || '').replace(/[^0-9]/g, '');
            const targetGradeNum = String(g).replace(/[^0-9]/g, '');
            return sGradeNum === targetGradeNum && !isExcludedStudentName(s.name);
          })
          .sort((a, b) => b.value - a.value);
        if (sortedForGrade.length > 0) {
          result.push(sortedForGrade[0]);
        }
      });
      // Sort the final 3 winners by grade ascending
      return result.sort((a, b) => a.grade.localeCompare(b.grade));
    };

    return {
      korSpeed: getTopPerGrade(korSpeeds),
      engSpeed: getTopPerGrade(engSpeeds),
      korGrowth: getTopPerGrade(korGrowths),
      engGrowth: getTopPerGrade(engGrowths)
    };
  }, [englishDb, koreanDb]);

  // ✨ 4. INTEGRATED STATS PRECOMPUTED MATRIX
  const integratedStats = useMemo(() => {
    const listMonths = ['5월', '6월', '7월', '8월', '9월', '10월'];
    const listGrades = ['1', '2', '3'];
    const listDepts = ['항공서비스', '부사관경영', 'SNS마케팅', '콘텐츠디자인'];

    const getAverageForCell = (lang: 'english' | 'korean', grade: string, dept: string, mStr: string) => {
      const db = lang === 'english' ? englishDb : koreanDb;
      const targetGradeNum = String(grade).replace(/[^0-9]/g, '');

      const filtered = db.filter(r => {
        const { grade: rGrade, department: rDept } = resolveStudentGradeAndDept(r.studentId, r.grade, r.department);
        const rGradeNum = String(rGrade).replace(/[^0-9]/g, '');

        return (
          rGradeNum === targetGradeNum && 
          !isExcludedStudentName(r.name) &&
          isDeptMatch(rDept, dept) && 
          getMonthNumber(r.month) === getMonthNumber(mStr)
        );
      });
      if (filtered.length === 0) return 0;
      const sum = filtered.reduce((acc, r) => acc + r.speed, 0);
      return Math.round(sum / filtered.length);
    };

    const getGradeAverage = (lang: 'english' | 'korean', grade: string, mStr: string) => {
      const targetGradeNum = String(grade).replace(/[^0-9]/g, '');
      const classAveragesOfGrade: number[] = [];

      listDepts.forEach(dept => {
        const cellAvg = getAverageForCell(lang, targetGradeNum, dept, mStr);
        if (cellAvg > 0) {
          classAveragesOfGrade.push(cellAvg);
        }
      });

      if (classAveragesOfGrade.length === 0) return 0;
      const sum = classAveragesOfGrade.reduce((acc, val) => acc + val, 0);
      return Math.round(sum / classAveragesOfGrade.length);
    };

    const flexOverallAverage = (lang: 'english' | 'korean', mStr: string) => {
      const activeClassAverages: number[] = [];

      listGrades.forEach(g => {
        listDepts.forEach(dept => {
          const cellAvg = getAverageForCell(lang, g, dept, mStr);
          if (cellAvg > 0) {
            activeClassAverages.push(cellAvg);
          }
        });
      });

      if (activeClassAverages.length === 0) return 0;
      const sum = activeClassAverages.reduce((acc, val) => acc + val, 0);
      return Math.round(sum / activeClassAverages.length);
    };

    // Compact layout mapping -> full display per request
    const mapDisplayName = (d: string) => {
      if (d === '항공' || d === '항공서비스') return '항공서비스';
      if (d === '부사관' || d === '부사관경영') return '부사관경영';
      if (d === 'SNS' || d === 'SNS마케팅') return 'SNS마케팅';
      if (d === '콘텐츠' || d === '콘텐츠디자인' || d === '컨텐츠') return '콘텐츠디자인';
      return d;
    };

    // Prepare grid data for english and korean
    const compileGrid = (lang: 'english' | 'korean') => {
      const rows: { grade: string; dept: string; label: string; values: number[] }[] = [];
      
      // 12 department rows
      listGrades.forEach(g => {
        listDepts.forEach(d => {
          const values = listMonths.map(m => getAverageForCell(lang, g, d, m));
          rows.push({
            grade: g,
            dept: d,
            label: `${g}학년 ${mapDisplayName(d)}`,
            values
          });
        });
      });

      // 3 Grade average rows
      const gradeAverages = listGrades.map(g => {
        const values = listMonths.map(m => getGradeAverage(lang, g, m));
        return {
          label: `${g}학년 평균`,
          values
        };
      });

      // Total average row
      const overallAverage = {
        label: '전체 평균',
        values: listMonths.map(m => flexOverallAverage(lang, m))
      };

      return {
        rows,
        gradeAverages,
        overallAverage
      };
    };

    return {
      months: listMonths,
      english: compileGrid('english'),
      korean: compileGrid('korean')
    };
  }, [englishDb, koreanDb]);

  // ✨ 5. TIME SERIES FOR GRAPH TREND DISPLAY
  const growthTrendsTimeline = useMemo(() => {
    return sortedMonths
      .filter(m => !!mvpLocks[m]) // Only show months whose MVP lock is closed/locked (MVP 마감)
      .map(m => {
        const korRecords = koreanDb.filter(r => r.month === m);
        const engRecords = englishDb.filter(r => r.month === m);

        // Exclude 결시 (absent, speed === 0)
        const activeKor = korRecords.filter(r => r.speed > 0);
        const activeEng = engRecords.filter(r => r.speed > 0);

        const monthIndex = integratedStats.months.indexOf(m);
        const korAvg = monthIndex !== -1 ? (integratedStats.korean.overallAverage.values[monthIndex] || 0) : 0;
        const engAvg = monthIndex !== -1 ? (integratedStats.english.overallAverage.values[monthIndex] || 0) : 0;

        return {
          month: m,
          korAvg,
          engAvg,
          recordsCount: activeKor.length + activeEng.length
        };
      });
  }, [sortedMonths, koreanDb, englishDb, mvpLocks, integratedStats]);

  // Is data sufficient?
  const hasData = studentCertificates.length > 0 && (englishDb.length > 0 || koreanDb.length > 0);

  return (
    <div className="w-full max-w-5xl space-y-8 animate-fade-in py-2">
      
      {/* 🚀 Top Header Section */}
      <div className="bg-white rounded-3xl border border-indigo-100 shadow-xs p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
        <div className="absolute top-0 bottom-0 left-0 w-1.5 bg-indigo-600" />
        
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-3 py-1 bg-indigo-50 border border-indigo-150 text-indigo-700 text-[10px] font-bold rounded-lg uppercase tracking-wider">
              <Award className="h-3.5 w-3.5 text-indigo-600 animate-bounce" />
              인비고 타자 챌린지 통계 센터
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 text-slate-700 border border-slate-200 text-[9.5px] font-bold rounded-lg font-mono">
              데이터 연동 중 🔗
            </span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-stone-900 tracking-tight">
            교사용 데이터 분석 대시보드
          </h2>
          <p className="text-xs text-stone-400 font-medium font-sans">
            구글 스프레드시트와 연동되어 있으며 등급 달성률, 월간 MVP,  명예의 전당 대상자를 추출합니다.
          </p>
        </div>

        {/* Action buttons: Integrated Excel Download + Settings */}
        <div className="shrink-0 flex flex-wrap items-center gap-2.5">
          {hasData && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('achievement');
                setTimeout(() => {
                  document.getElementById('class-cert-print-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 80);
              }}
              className="px-4 py-2.5 rounded-2xl text-xs font-extrabold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 shadow-xs transition-all flex items-center gap-2 cursor-pointer border border-indigo-200"
            >
              <Printer className="h-4 w-4 text-indigo-600" />
              <span>반별 급수 명단 인쇄</span>
            </button>
          )}
          {hasData && (
            <button
              type="button"
              onClick={() => {
                exportIntegratedAnalyticsWorkbook({
                  students: studentCertificates,
                  englishDb,
                  koreanDb,
                  sortedMonths,
                  integratedStats,
                  aggregateStats,
                  allMonthsStats,
                  monthlyDataHistory,
                  mvpLocks,
                  cumulativeFinalAwards,
                  monthlyCertifiedUpgradeMap: monthlyCertifiedRoster.upgrade,
                  nameMismatchList
                });
                setExcelDownloaded(true);
                setTimeout(() => setExcelDownloaded(false), 2500);
              }}
              className="px-4 py-2.5 rounded-2xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 shadow-xs transition-all flex items-center gap-2 cursor-pointer border border-emerald-700/60"
            >
              {excelDownloaded ? (
                <>
                  <Check className="h-4 w-4 text-emerald-100" />
                  <span>엑셀 다운로드 완료!</span>
                </>
              ) : (
                <>
                  <FileSpreadsheet className="h-4 w-4 text-emerald-100" />
                  <span>통합 통계 엑셀 (.xlsx)</span>
                  <Download className="h-3.5 w-3.5 text-emerald-100" />
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onShowSettings}
            className="px-4.5 py-2.5 rounded-2xl text-xs font-extrabold text-white bg-slate-800 hover:bg-slate-900 shadow-xs transition-colors flex items-center gap-2 cursor-pointer border border-slate-755"
          >
            <Settings className="h-4 w-4 text-slate-350" />
            <span>관리자 설정</span>
          </button>
        </div>
      </div>

      {/* 🗂️ Interactive Responsive Dashboard Tabs */}
      <div className="flex flex-row overflow-x-auto flex-nowrap border-b border-stone-200 pb-1 scrollbar-none gap-1 sm:gap-2">
        <button
          onClick={() => setActiveTab('integrated_stats')}
          className={`px-4 py-3 text-xs sm:text-sm font-bold flex items-center gap-2 transition-all border-b-2 shrink-0 cursor-pointer ${
            activeTab === 'integrated_stats' 
              ? 'border-indigo-600 text-indigo-600' 
              : 'border-transparent text-stone-400 hover:text-stone-700'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>전체 현황</span>
        </button>

        <button
          onClick={() => setActiveTab('achievement')}
          className={`px-4 py-3 text-xs sm:text-sm font-bold flex items-center gap-2 transition-all border-b-2 shrink-0 cursor-pointer ${
            activeTab === 'achievement' 
              ? 'border-indigo-600 text-indigo-600' 
              : 'border-transparent text-stone-400 hover:text-stone-750'
          }`}
        >
          <BarChart2 className="h-4 w-4" />
          <span>급수 취득 현황</span>
        </button>

        <button
          onClick={() => setActiveTab('monthly_snacks')}
          className={`px-4 py-3 text-xs sm:text-sm font-bold flex items-center gap-2 transition-all border-b-2 shrink-0 cursor-pointer ${
            activeTab === 'monthly_snacks' 
              ? 'border-indigo-600 text-indigo-600' 
              : 'border-transparent text-stone-400 hover:text-stone-700'
          }`}
        >
          <Calendar className="h-4 w-4" />
          <span>월간 MVP</span>
        </button>

        <button
          onClick={() => setActiveTab('final_awards')}
          className={`px-4 py-3 text-xs sm:text-sm font-bold flex items-center gap-2 transition-all border-b-2 shrink-0 cursor-pointer ${
            activeTab === 'final_awards' 
              ? 'border-indigo-600 text-indigo-600' 
              : 'border-transparent text-stone-400 hover:text-stone-700'
          }`}
        >
          <Trophy className="h-4 w-4" />
          <span>명예의 전당</span>
        </button>

        <button
          onClick={() => setActiveTab('growth_trends')}
          className={`px-4 py-3 text-xs sm:text-sm font-bold flex items-center gap-2 transition-all border-b-2 shrink-0 cursor-pointer ${
            activeTab === 'growth_trends' 
              ? 'border-indigo-600 text-indigo-600' 
              : 'border-transparent text-stone-400 hover:text-stone-700'
          }`}
        >
          <TrendingUp className="h-4 w-4" />
          <span>인비 챌린지 타자 성장 그래프</span>
        </button>
      </div>

      {/* Loading state / Empty Data alert */}
      {!hasData ? (
        <div className="text-center py-24 bg-white rounded-3xl border border-dashed border-stone-300 max-w-lg mx-auto p-8 space-y-4">
          <ShieldAlert className="h-12 w-12 text-stone-300 mx-auto" />
          <div className="space-y-1.5">
            <h4 className="text-base font-black text-stone-750">분석을 구동할 데이터베이스가 고갈되었습니다</h4>
            <p className="text-xs text-stone-400 leading-relaxed">
              연동된 구글 시트의 <code className="font-mono bg-stone-100 text-rose-600 px-1.5 py-0.5 rounded text-[11px]">english_all</code> 혹은 <code className="font-mono bg-stone-100 text-rose-600 px-1.5 py-0.5 rounded text-[11px]">korean_all</code>에 타자 수련 레코드를 입수하여 주십시오.
            </p>
          </div>
          <button 
            onClick={onShowSettings}
            className="px-4 py-2 text-xs font-bold bg-indigo-50 border border-indigo-150 rounded-xl text-indigo-700"
          >
            시트 연동 매뉴얼 보기
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          
          {/* 📋 TAB 1: BASIC ANALYSIS & LEVEL DISTRIBUTIONS */}
          {activeTab === 'achievement' && (
            <div className="space-y-8 animate-fade-in">
              
              {/* Overall KPI Cards Board */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                
                <div className="bg-white rounded-2xl border border-stone-200/60 p-5 flex items-center gap-4 shadow-2xs">
                  <div className="p-3 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-xl">
                    <Users className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] text-stone-450 font-bold uppercase tracking-wider">전체 학생</p>
                    <h4 className="text-xl font-black text-stone-900 tracking-tight font-mono mt-0.5">{aggregateStats.totalCount}명</h4>
                    <p className="text-[9.5px] font-bold text-stone-400 mt-0.5">챌린지 참여 전체 학생</p>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-stone-200/60 p-5 flex items-center gap-4 shadow-2xs">
                  <div className="p-3 bg-emerald-50 border border-emerald-100 text-emerald-600 rounded-xl">
                    <CheckCircle className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] text-stone-450 font-bold uppercase tracking-wider">3급 이상 인증 성공률</p>
                    <h4 className="text-xl font-black text-emerald-700 tracking-tight font-mono mt-0.5">{aggregateStats.certRate}%</h4>
                    <p className="text-[9.5px] font-bold text-stone-400 mt-0.5">{aggregateStats.certifiedCount}명 합격 / {aggregateStats.failCount}명 미달</p>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-stone-200/60 p-5 flex items-center gap-4 shadow-2xs">
                  <div className="p-3 bg-amber-50 border border-amber-100 text-amber-600 rounded-xl">
                    <TrendingUp className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] text-stone-450 font-bold uppercase tracking-wider">평균 한글 타자 속도</p>
                    <h4 className="text-xl font-black text-amber-700 tracking-tight font-mono mt-0.5">{aggregateStats.avgKor}타</h4>
                    <p className="text-[9.5px] font-bold text-stone-400 mt-0.5">전체 학생의 한글 타자 평균 속도</p>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-stone-200/60 p-5 flex items-center gap-4 shadow-2xs">
                  <div className="p-3 bg-violet-50 border border-violet-100 text-violet-600 rounded-xl">
                    <Flame className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] text-stone-450 font-bold uppercase tracking-wider">평균 영어 타자 속도</p>
                    <h4 className="text-xl font-black text-violet-700 tracking-tight font-mono mt-0.5">{aggregateStats.avgEng}타</h4>
                    <p className="text-[9.5px] font-bold text-stone-400 mt-0.5">전체 학생의 영어 타자 평균 속도</p>
                  </div>
                </div>

              </div>

              {/* Grid 2 Column: Left Bottleneck | Right Level Distribution */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

                {/* Left Column: Failure bottleneck analysis */}
                <div className="bg-white rounded-2xl border border-stone-200/60 p-6 space-y-6 shadow-2xs">
                  <div className="pb-2 border-b border-stone-100 flex justify-between items-center">
                    <h4 className="text-xs font-black text-stone-900 tracking-wider uppercase flex items-center gap-1.5">
                      <AlertCircle className="h-4 w-4 text-rose-500 animate-pulse" />
                      급수 미달 요인 분석 
                    </h4>
                    <span className="text-[10px] font-bold text-rose-650 bg-rose-50 px-2 py-0.5 rounded-lg">타자 꿈나무 {aggregateStats.bottleneck.totalFails}명 분석</span>
                  </div>

                  {aggregateStats.bottleneck.totalFails === 0 ? (
                    <div className="text-center py-10 bg-emerald-50/50 border border-emerald-100 rounded-2xl p-6">
                      <Flame className="h-8 w-8 text-emerald-600 mx-auto mb-2 animate-bounce" />
                      <h4 className="text-xs font-black text-emerald-800">전체 학생 급수 획득!</h4>
                      <p className="text-[11.5px] text-emerald-600 mt-1 leading-relaxed">
                        현재 전체 학생이 한글 및 영어 타자 자격 인증 최저인 3급 이상을 동시에 달성하였습니다!
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      
                      {/* Summary Insight */}
                      <div className="p-3.5 bg-stone-50 border border-stone-200/80 rounded-xl text-xs space-y-1">
                        <span className="font-extrabold text-stone-850 flex items-center gap-1.5">
                          <Lightbulb className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                          분석 리포트
                        </span>
                        <p className="text-[11.1px] text-stone-600 font-medium leading-relaxed">
                          {(() => {
                            const b = aggregateStats.bottleneck;
                            if (b.engRate > b.korRate && b.engRate > b.bothRate) {
                              return `인비고 타자 꿈나무의 ${b.engRate}%가 '영어 타자 실력 부족'으로 인해 급수를 취득하지 못하고 있습니다. 영어 타자 연습에 조금 더 힘써주세요!`;
                            } else if (b.korRate > b.engRate && b.korRate > b.bothRate) {
                              return `인비고 타자 꿈나무의 ${b.korRate}%가 '한글 타자 실력 부족'으로 인해 급수를 취득하지 못하고 있습니다. 영어 타자 연습에 조금 더 힘써주세요!`;
                            } else {
                              return `다수의 타자 꿈나무 학생(${b.bothRate}%)이 한글과 영어 타자 모두에서 최저 등급(100/150타)을 도달하지 못해, 한글/영어 모두 집중 훈련이 필요합니다.`;
                            }
                          })()}
                        </p>
                      </div>

                      {/* Progress bars of bottlenecks */}
                      <div className="space-y-4">
                        
                        {/* English fail bottle */}
                        <div className="space-y-1">
                          <div className="flex justify-between items-center text-xs font-bold text-slate-800">
                            <span>영어 타자만 미달</span>
                            <span className="font-mono text-rose-600">{aggregateStats.bottleneck.engRate}% <span className="text-stone-400 font-normal">({aggregateStats.bottleneck.engCount}명)</span></span>
                          </div>
                          <div className="h-3.5 w-full bg-stone-100 rounded-full overflow-hidden">
                            <div className="h-full bg-rose-500 rounded-full" style={{ width: `${aggregateStats.bottleneck.engRate}%` }} />
                          </div>
                          <p className="text-[10px] text-stone-400">한글은 3급 이상(150타+) 달성했으나 영어 최저 기준(100타) 미달</p>
                        </div>

                        {/* Korean fail bottle */}
                        <div className="space-y-1">
                          <div className="flex justify-between items-center text-xs font-bold text-slate-800">
                            <span>한글 타자만 미달</span>
                            <span className="font-mono text-rose-600">{aggregateStats.bottleneck.korRate}% <span className="text-stone-400 font-normal">({aggregateStats.bottleneck.korCount}명)</span></span>
                          </div>
                          <div className="h-3.5 w-full bg-stone-100 rounded-full overflow-hidden">
                            <div className="h-full bg-amber-500 rounded-full" style={{ width: `${aggregateStats.bottleneck.korRate}%` }} />
                          </div>
                          <p className="text-[10px] text-stone-400">영어는 3급 이상(100타+) 달성했으나 한글 최저 기준(150타) 미달</p>
                        </div>

                        {/* Both fail bottle */}
                        <div className="space-y-1">
                          <div className="flex justify-between items-center text-xs font-bold text-slate-800">
                            <span>한글/영어 타자 모두 미달</span>
                            <span className="font-mono text-rose-600">{aggregateStats.bottleneck.bothRate}% <span className="text-stone-400 font-normal">({aggregateStats.bottleneck.bothCount}명)</span></span>
                          </div>
                          <div className="h-3.5 w-full bg-stone-100 rounded-full overflow-hidden">
                            <div className="h-full bg-stone-400 rounded-full" style={{ width: `${aggregateStats.bottleneck.bothRate}%` }} />
                          </div>
                          <p className="text-[10px] text-stone-400">한글(150타 미만) 및 영어(100타 미만) 둘 다 최저 미충족</p>
                        </div>

                      </div>

                    </div>
                  )}
                </div>

                {/* Right Column: Level Distribution Ratios Card */}
                <div className="bg-white rounded-2xl border border-stone-200/60 p-6 space-y-4 shadow-2xs flex flex-col justify-between">
                  <div className="space-y-4">
                    <h4 className="text-xs font-black text-stone-900 tracking-wider uppercase pb-2 border-b border-stone-100">
                      인비 챌린지 자격 급수 보유 통계
                    </h4>
                    <div className="grid grid-cols-2 gap-3 text-center">
                      <div className="p-4 bg-rose-50 border border-slate-100 rounded-2xl animate-fade-in">
                        <span className="text-[11px] font-bold text-rose-600 block">타자 1급 인증 🥇</span>
                        <span className="text-2xl font-black text-rose-800 font-mono mt-0.5 inline-block">{aggregateStats.level1Count}명</span>
                      </div>
                      <div className="p-4 bg-amber-50 border border-slate-100 rounded-2xl animate-fade-in">
                        <span className="text-[11px] font-bold text-amber-600 block">타자 2급 인증 🥈</span>
                        <span className="text-2xl font-black text-amber-800 font-mono mt-0.5 inline-block">{aggregateStats.level2Count}명</span>
                      </div>
                      <div className="p-4 bg-emerald-50 border border-slate-100 rounded-2xl animate-fade-in">
                        <span className="text-[11px] font-bold text-emerald-600 block">타자 3급 인증 🥉</span>
                        <span className="text-2xl font-black text-emerald-800 font-mono mt-0.5 inline-block">{aggregateStats.level3Count}명</span>
                      </div>
                      <div className="p-4 bg-slate-50 border border-slate-100 rounded-2xl animate-fade-in">
                        <span className="text-[11px] font-bold text-slate-550 block">타자 꿈나무 🌱</span>
                        <span className="text-2xl font-black text-slate-700 font-mono mt-0.5 inline-block">{aggregateStats.failCount}명</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 bg-indigo-50/50 border border-indigo-100 rounded-2xl text-[11px] text-indigo-850 font-medium leading-relaxed font-sans mt-4">
                    💡 <strong>인증 달성 팁:</strong> 학생들의 한글 타자와 영어 타자 모두가 자격 기준을 통과해야 타자 급수를 취득합니다. 
                  </div>
                </div>

              </div>

              {/* 📋 월별 급수 취득자 명단 조회 (전체 학번 오름차순) */}
              {(() => {
                const activeMap = certRosterMode === 'final' ? monthlyCertifiedRoster.final : monthlyCertifiedRoster.upgrade;
                const rosterList = activeMap[selectedCertRosterMonth] || [];

                const handleCopyRoster = () => {
                  if (rosterList.length === 0) return;
                  const text = rosterList.map(r => `${r.studentId}\t${r.name}`).join('\n');
                  navigator.clipboard?.writeText(text).then(() => {
                    setCopiedRoster(true);
                    setTimeout(() => setCopiedRoster(false), 2000);
                  }).catch(() => {});
                };

                return (
                  <div className="bg-white rounded-2xl border border-indigo-100 p-6 space-y-5 shadow-2xs">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-stone-100">
                      <div className="space-y-1">
                        <h4 className="text-[13px] font-black text-stone-900 tracking-wider uppercase flex items-center gap-1.5 font-sans">
                          <Calendar className="h-4 w-4 text-indigo-600" />
                          월별 급수 취득자 명단 (전체 학번 오름차순)
                        </h4>
                        <p className="text-[11px] text-stone-400 font-sans">
                          {certRosterMode === 'final'
                            ? '선택한 월에 최종 인증 급수를 달성한 학생 명단입니다. (전체 학년 통합 학번 오름차순)'
                            : '선택한 월에 최초로 급수를 취득했거나 상위 급수로 승급한 학생 명단입니다.'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex p-0.5 bg-stone-100 rounded-xl border border-stone-200 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setCertRosterMode('final')}
                            className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                              certRosterMode === 'final'
                                ? 'bg-indigo-600 text-white shadow-2xs'
                                : 'text-stone-600 hover:text-stone-900'
                            }`}
                          >
                            최종 급수 달성월
                          </button>
                          <button
                            type="button"
                            onClick={() => setCertRosterMode('upgrade')}
                            className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                              certRosterMode === 'upgrade'
                                ? 'bg-indigo-600 text-white shadow-2xs'
                                : 'text-stone-600 hover:text-stone-900'
                            }`}
                          >
                            신규·승급 포함
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={handleCopyRoster}
                          disabled={rosterList.length === 0}
                          className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 text-emerald-800 border border-emerald-200 text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedRoster ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              <span>학번·이름 복사됨</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5 text-emerald-600" />
                              <span>학번·이름 명단 복사</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Month Selector Buttons */}
                    <div className="p-1.5 bg-stone-50 border border-stone-200/70 rounded-2xl">
                      <div className="flex items-stretch gap-1 sm:gap-2">
                        {sortedMonths.map(m => {
                          const count = (activeMap[m] || []).length;
                          const isSelected = selectedCertRosterMonth === m;
                          return (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setSelectedCertRosterMonth(m)}
                              className={`flex-1 min-w-0 px-1.5 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs font-black transition-all flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
                                isSelected
                                  ? 'bg-indigo-600 text-white shadow-xs'
                                  : 'bg-white text-stone-600 hover:bg-stone-100 hover:text-stone-900 border border-stone-200/60'
                              }`}
                            >
                              <span>{m}</span>
                              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                                isSelected ? 'bg-white/20 text-white' : 'bg-stone-100 text-stone-500'
                              }`}>
                                {count}명
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Certified Student List Table (학번 오름차순) */}
                    {rosterList.length === 0 ? (
                      <div className="py-10 text-center text-xs text-stone-400 font-semibold bg-stone-50/50 rounded-xl border border-dashed border-stone-200">
                        {selectedCertRosterMonth}에 급수를 취득한 학생이 없습니다.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs px-1">
                          <span className="font-bold text-stone-600">
                            <strong className="text-indigo-700">{selectedCertRosterMonth}</strong> 급수 취득자 총 <strong className="text-indigo-700 font-mono">{rosterList.length}명</strong>
                          </span>
                          <span className="text-[10.5px] text-stone-400 font-medium">
                            전체 학번 오름차순 정렬
                          </span>
                        </div>

                        <div className="overflow-x-auto max-h-96 overflow-y-auto rounded-xl border border-stone-200/80">
                          <table className="w-full text-xs text-left text-stone-700">
                            <thead className="bg-stone-50 text-[10.5px] text-stone-500 uppercase tracking-wider border-b border-stone-200 sticky top-0 z-10">
                              <tr>
                                <th className="py-2.5 px-4 text-center w-16">번호</th>
                                <th className="py-2.5 px-4 text-center w-28">학번</th>
                                <th className="py-2.5 px-4">이름</th>
                                <th className="py-2.5 px-4 text-right">취득 급수</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-stone-100 bg-white">
                              {rosterList.map((item, idx) => (
                                <tr key={item.studentId} className="hover:bg-indigo-50/30 transition-colors">
                                  <td className="py-2 px-4 text-center font-mono text-stone-400 font-semibold">
                                    {idx + 1}
                                  </td>
                                  <td className="py-2 px-4 text-center font-mono font-extrabold text-stone-900">
                                    {item.studentId}
                                  </td>
                                  <td className="py-2 px-4 font-bold text-stone-900 text-[13px]">
                                    {item.name}
                                  </td>
                                  <td className="py-2 px-4 text-right">
                                    <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-black border ${
                                      item.points === 3
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : item.points === 2
                                        ? 'bg-slate-100 text-slate-800 border-slate-200'
                                        : 'bg-orange-50 text-orange-800 border-orange-200'
                                    }`}>
                                      {item.points === 3 ? '🥇' : item.points === 2 ? '🥈' : '🥉'} {item.statusTag}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 🖨️ 반별 타자 급수 취득 명단 출력 (1급·2급·3급, 반당 1장 인쇄) */}
              <ClassCertPrintSection studentCertificates={studentCertificates} />

              {/* Student detail lookup table inside teacher area */}
              <div id="student-record-master" className="bg-white rounded-2xl border border-stone-200/60 p-6 space-y-6 shadow-2xs overflow-hidden">
                
                {/* Header with KPI count */}
                <div className="flex justify-between items-center flex-wrap gap-3 pb-3 border-b border-stone-100">
                  <div className="space-y-1">
                    <h4 className="text-[13px] font-black text-stone-900 tracking-wider uppercase flex items-center gap-1.5 font-sans">
                      <UserCheck className="h-4 w-4 text-indigo-600" />
                      전교(학년/학과) 학생 타자 기록 및 급수 취득 현황
                    </h4>
                    <p className="text-[11px] text-stone-400 font-sans">전체 학생의 한글/영어 타자의 최고 성적 결과입니다.</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[10px] text-stone-400 font-bold block">조건 필터링 결과</span>
                    <strong className="text-lg font-mono font-black text-indigo-700">{filteredStudents.length} </strong>
                    <span className="text-xs text-stone-500 font-bold">/ {studentCertificates.length}명</span>
                  </div>
                </div>

                {/* Unified Interactive Filter Console */}
                <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-3">
                  
                  <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                    
                    {/* Grade Selector Group */}
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-stone-450 uppercase tracking-wider block">학년 선택 필터</span>
                      <div className="flex gap-1">
                        {['all', '1', '2', '3'].map((g) => (
                          <button
                            key={g}
                            onClick={() => setFilterGrade(g)}
                            className={`flex-1 py-1.5 text-xs font-black rounded-lg border transition-all ${
                              filterGrade === g 
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs' 
                                : 'bg-white text-stone-500 border-stone-200 hover:bg-stone-50'
                            }`}
                          >
                            {g === 'all' ? '전체' : `${g}학년`}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Department Dropdown / Badges */}
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-stone-450 uppercase tracking-wider block">학과 선택 필터</span>
                      <select
                        value={filterDept}
                        onChange={(e) => setFilterDept(e.target.value)}
                        className="w-full bg-white border border-stone-200 rounded-lg p-1.5 text-xs font-bold text-stone-700 focus:outline-none focus:border-indigo-500"
                      >
                        <option value="all">전체 학과</option>
                        {availableDepts.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>

                    {/* Achievement Month Filter */}
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-stone-450 uppercase tracking-wider block font-sans">인증 달성월 필터</span>
                      <select
                        value={filterMonth}
                        onChange={(e) => setFilterMonth(e.target.value)}
                        className="w-full bg-white border border-stone-200 rounded-lg p-1.5 text-xs font-bold text-stone-700 focus:outline-none focus:border-indigo-500"
                      >
                        <option value="all">전체 (달성+미달)</option>
                        <option value="미달">미달성 상태</option>
                        {availableAchievementMonths.map((m) => (
                          <option key={m} value={m}>{m} 달성자</option>
                        ))}
                      </select>
                    </div>

                    {/* Certificate Level (급수) Filter */}
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-stone-450 uppercase tracking-wider block font-sans">급수 취득 필터</span>
                      <select
                        value={filterLevel}
                        onChange={(e) => setFilterLevel(e.target.value)}
                        className="w-full bg-white border border-stone-200 rounded-lg p-1.5 text-xs font-bold text-stone-700 focus:outline-none focus:border-indigo-500"
                      >
                        <option value="all">전체 급수</option>
                        <option value="1">1급 취득자</option>
                        <option value="2">2급 취득자</option>
                        <option value="3">3급 취득자</option>
                        <option value="0">타자 꿈나무</option>
                      </select>
                    </div>

                    {/* Search Field */}
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-stone-450 uppercase tracking-wider block font-sans">이름 / 학번 검색</span>
                      <div className="relative">
                        <span className="absolute inset-y-0 left-0 flex items-center pl-2.5 pointer-events-none text-stone-400">
                          <Search className="h-3.5 w-3.5" />
                        </span>
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="이름 또는 학번 검색"
                          className="w-full pl-8 pr-3 py-1.5 text-xs border border-stone-200 rounded-lg bg-white placeholder-stone-400 text-stone-700 focus:outline-none focus:border-indigo-500 font-bold font-sans"
                        />
                      </div>
                    </div>

                  </div>

                </div>

                <div className="overflow-x-auto min-w-full rounded-xl border border-stone-100 font-sans">
                  <table className="w-full text-xs text-left text-stone-600">
                    <thead className="bg-stone-50 text-[10px] text-stone-400 uppercase tracking-wider border-b border-stone-100">
                      <tr>
                        <th className="py-2.5 px-3 text-center">학번</th>
                        <th className="py-2.5 px-3">이름</th>
                        <th className="py-2.5 px-3">학년/학과</th>
                        <th className="py-2.5 px-3">한글 타수(급수)</th>
                        <th className="py-2.5 px-3">영어 타수(급수)</th>
                        <th className="py-2.5 px-3 text-center">최종 인증 획득월</th>
                        <th className="py-2.5 px-3 text-right">최종 인증 등급 (급수 및 타수)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {filteredStudents.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-stone-400 font-semibold">
                            조건에 맞는 학생이 없습니다.
                          </td>
                        </tr>
                      ) : (
                        filteredStudents.map((s, idx) => {
                          let displayFinal = '';
                          if (s.finalPoints === 3) displayFinal = '🥇 타자 1급';
                          else if (s.finalPoints === 2) displayFinal = '🥈 타자 2급';
                          else if (s.finalPoints === 1) displayFinal = '🥉 타자 3급';
                          else displayFinal = '🌱 타자 꿈나무';

                          return (
                            <tr key={idx} className="hover:bg-slate-50/40 transition-colors">
                              <td className="py-2.5 px-3 text-center font-mono text-stone-900 font-extrabold">{s.studentId}</td>
                              <td className="py-2.5 px-3 font-bold text-stone-850 text-[13px]">{s.name}</td>
                              <td className="py-2.5 px-3 text-stone-500 font-medium">{s.grade}학년 / {s.department}</td>
                              <td className="py-2.5 px-3">
                                <div>
                                  <span className="font-mono font-bold text-amber-700 text-[12.5px]">{s.maxKorSpeed}타</span>
                                  <span className={`ml-1 px-1.5 py-0.2 text-[9.5px] rounded-md font-bold ${
                                    s.korPoints === 3 ? 'bg-amber-50 text-amber-700' :
                                    s.korPoints === 2 ? 'bg-slate-100 text-slate-700' :
                                    s.korPoints === 1 ? 'bg-orange-50 text-orange-700' :
                                    'bg-stone-100 text-stone-400'
                                  }`}>
                                    {getLevelName(s.korPoints)}
                                  </span>
                                </div>
                                <div className="text-[10px] text-stone-400">최근: {s.korSpeed}타</div>
                              </td>
                              <td className="py-2.5 px-3">
                                <div>
                                  <span className="font-mono font-bold text-violet-755 text-[12.5px]">{s.maxEngSpeed}타</span>
                                  <span className={`ml-1 px-1.5 py-0.2 text-[9.5px] rounded-md font-bold ${
                                    s.engPoints === 3 ? 'bg-amber-50 text-amber-700' :
                                    s.engPoints === 2 ? 'bg-slate-105 text-slate-700' :
                                    s.engPoints === 1 ? 'bg-orange-50 text-orange-705' :
                                    'bg-stone-100 text-stone-400'
                                  }`}>
                                    {getLevelName(s.engPoints)}
                                  </span>
                                </div>
                                <div className="text-[10px] text-stone-400">최근: {s.engSpeed}타</div>
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                {s.levelAchievedMonth !== '-' ? (
                                  <span className="font-black text-indigo-755 bg-indigo-50 border border-indigo-100/60 px-2 py-0.5 rounded-md text-[10.5px]">
                                    {s.levelAchievedMonth} 달성
                                  </span>
                                ) : (
                                  <span className="text-stone-350 text-[11px]">-</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <span className={`inline-block px-3 py-1.5 font-black rounded-lg border text-[13.5px] leading-tight ${
                                  s.finalPoints === 3 ? 'bg-amber-50 text-amber-850 border-amber-200' :
                                  s.finalPoints === 2 ? 'bg-slate-50 text-slate-800 border-slate-200' :
                                  s.finalPoints === 1 ? 'bg-orange-50/80 text-orange-850 border-orange-200' :
                                  'bg-stone-50 text-stone-400 border-stone-200/80'
                                }`}>
                                  {displayFinal}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 🔍 한글·영어·학생명단 이름 불일치 점검표 */}
              <div className="bg-white rounded-2xl border border-rose-200/80 p-6 space-y-5 shadow-2xs overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-100">
                  <div className="space-y-1">
                    <h4 className="text-[13px] font-black text-stone-900 tracking-wider uppercase flex items-center gap-1.5 font-sans">
                      <AlertCircle className="h-4 w-4 text-rose-600" />
                      두 과목(한글·영어) 및 학생명단 이름 불일치 점검표
                    </h4>
                    <p className="text-[11px] text-stone-400 font-sans">
                      같은 학번인데 영어 시트, 한글 시트, 학생명단(students_auth)의 이름이 서로 다른 경우(예: 한쪽에만 (위탁)/(자퇴) 표기, 오타 등)를 자동으로 찾아 정리합니다.
                    </p>
                  </div>
                  <div className="shrink-0">
                    <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black border ${
                      nameMismatchList.length > 0
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}>
                      {nameMismatchList.length > 0 ? `불일치 ${nameMismatchList.length}건` : '모두 일치 (0건)'}
                    </span>
                  </div>
                </div>

                {nameMismatchList.length === 0 ? (
                  <div className="py-8 text-center text-xs text-emerald-700 font-bold bg-emerald-50/40 rounded-xl border border-emerald-100">
                    ✨ 학생명단·영어·한글 시트의 모든 학생 이름이 일치합니다.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-stone-200/80 font-sans">
                    <table className="w-full text-xs text-left text-stone-700">
                      <thead className="bg-stone-50 text-[10.5px] text-stone-500 uppercase tracking-wider border-b border-stone-200">
                        <tr>
                          <th className="py-2.5 px-3 text-center w-24">학번</th>
                          <th className="py-2.5 px-3">학년/학과</th>
                          <th className="py-2.5 px-3">학생명단 (auth)</th>
                          <th className="py-2.5 px-3">영어 (english_all)</th>
                          <th className="py-2.5 px-3">한글 (korean_all)</th>
                          <th className="py-2.5 px-3 text-right">불일치 유형</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 bg-white">
                        {nameMismatchList.map((m) => (
                          <tr key={m.studentId} className={m.hasExclusionDiff ? 'bg-rose-50/35 hover:bg-rose-50/60' : 'hover:bg-stone-50/60'}>
                            <td className="py-2.5 px-3 text-center font-mono font-extrabold text-stone-900">
                              {m.studentId}
                            </td>
                            <td className="py-2.5 px-3 text-stone-500 font-medium whitespace-nowrap">
                              {m.grade}학년 / {m.department}
                            </td>
                            <td className="py-2.5 px-3 font-bold text-stone-800">
                              {m.authName ? (
                                <span className={isExcludedStudentName(m.authName) ? 'text-rose-700' : ''}>
                                  {m.authName}
                                </span>
                              ) : (
                                <span className="text-stone-350 font-normal">미등록</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-bold text-indigo-800">
                              {m.engNames.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {m.engNames.map((n, idx) => (
                                    <span
                                      key={idx}
                                      className={`px-1.5 py-0.5 rounded-md text-[11px] ${
                                        isExcludedStudentName(n)
                                          ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                          : 'bg-indigo-50 text-indigo-800 border border-indigo-100'
                                      }`}
                                    >
                                      {n}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-stone-350 font-normal">기록 없음</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-bold text-emerald-800">
                              {m.korNames.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {m.korNames.map((n, idx) => (
                                    <span
                                      key={idx}
                                      className={`px-1.5 py-0.5 rounded-md text-[11px] ${
                                        isExcludedStudentName(n)
                                          ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                          : 'bg-emerald-50 text-emerald-800 border border-emerald-100'
                                      }`}
                                    >
                                      {n}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-stone-350 font-normal">기록 없음</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <span className={`inline-block px-2 py-0.5 rounded-md text-[10.5px] font-black border ${
                                m.hasExclusionDiff
                                  ? 'bg-rose-100 text-rose-800 border-rose-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}>
                                ⚠️ {m.mismatchReason}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

            </div>
          )}



          {/* 🟡 TAB 2: MONTHLY HALL OF FAME AWARDS (CHRONOLOGICAL ROLL-OVER) */}
          {activeTab === 'monthly_snacks' && (
            <div className="space-y-6 animate-fade-in">
              
              {/* Informative Rule Card */}
              <div className="bg-amber-50/50 border border-amber-200/65 rounded-2xl p-5 space-y-2 text-xs">
                <span className="font-black text-amber-850 flex items-center gap-1.5 uppercase">
                  <Star className="h-4 w-4 text-amber-600 animate-spin" />
                  ★ 월간 MVP 선정 방식 & 향상도 연속 응시(결시 제외) 로직
                </span>
                <p className="text-[11.2px] text-amber-800 font-medium leading-relaxed">
                  월간 MVP는 <strong>이전 달에 동일한 분야에서 수상한 이력이 있는 경우 해당 분야 순위권에서 제외</strong>됩니다. (단, 다른 분야에서는 수상할 수 있습니다.)
                  또한 같은 달에는 한 명의 학생이 여러 분야의 MVP를 중복하여 수상할 수 없습니다.<br/>
                  💡 <strong>최고 향상도 산정 방식:</strong> 중간에 결시가 껴있는 경우 향상도는 계산되지 않으며, <strong>결시 없이 직전월에 꾸준히 참석한 학생들만을 대상</strong>으로 당월 타수 - 직전월 타수를 계산합니다.
                </p>
              </div>

              {/* Month Select Buttons (5월 MVP ~ 10월 MVP 한 줄에 표시) */}
              <div className="w-full max-w-3xl mx-auto p-1.5 sm:p-2 bg-stone-50 border border-stone-200/60 rounded-2xl">
                <div className="flex items-stretch gap-1 sm:gap-2">
                  {sortedMonths.map((m, idx) => {
                    const isLocked = !!mvpLocks[m];
                    return (
                      <button
                        key={idx}
                        onClick={() => setSelectedMonth(m)}
                        className={`flex-1 min-w-0 px-1 sm:px-2.5 py-2 text-[10px] sm:text-xs font-black rounded-xl transition-all flex items-center justify-center gap-0.5 sm:gap-1 whitespace-nowrap cursor-pointer ${
                          selectedMonth === m 
                            ? 'bg-indigo-600 text-white shadow-xs' 
                            : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900 bg-white border border-stone-200/50'
                        }`}
                      >
                        <span>{m} MVP</span>
                        {isLocked && <span className="text-[9px] sm:text-[10px]" title="마감 완료">🔒</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Monthly Results Display */}
              {monthlyDataHistory[selectedMonth] && (() => {
                const winnersList = monthlyDataHistory[selectedMonth].winners || [];
                const monthlyKorSpeed = winnersList.filter(w => w.reason.includes('한글 최고 속도'));
                const monthlyEngSpeed = winnersList.filter(w => w.reason.includes('영어 최고 속도'));
                const monthlyKorGrowth = winnersList.filter(w => w.reason.includes('한글 최고 향상도'));
                const monthlyEngGrowth = winnersList.filter(w => w.reason.includes('영어 최고 향상도'));
                const isSelectedMonthLocked = !!mvpLocks[selectedMonth];

                return (
                  <div className="space-y-6">
                    
                    {/* Monthly Selected Winners Grid */}
                    <div className="bg-white rounded-2xl border border-indigo-100 shadow-xs p-6 space-y-5">
                      <div className="flex justify-between items-center pb-2 border-b border-indigo-50">
                        <h4 className="text-sm font-black text-indigo-950 flex items-center gap-2">
                          <Award className="h-5 w-5 text-indigo-600" />
                          🏆 {selectedMonth} MVP
                        </h4>
                        {isSelectedMonthLocked ? (
                          <span className="text-[10px] text-amber-800 font-extrabold bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200 flex items-center gap-1.5">
                            <Lock className="h-3 w-3 text-amber-600" />
                            <span>마감 (🔒 MVP 확정)</span>
                          </span>
                        ) : (
                          <span className="text-[10px] text-indigo-600 font-bold bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-100 flex items-center gap-1.5 animate-pulse">
                            <Unlock className="h-3 w-3 text-indigo-500" />
                            <span>실시간 분석 중(마감 전)</span>
                          </span>
                        )}
                      </div>

                      {winnersList.length === 0 ? (
                        <p className="text-center text-stone-400 text-xs py-8">이 달의 시상 데이터 또는 참가 기록이 충족되지 않았습니다.</p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          
                          {/* Kor Speed */}
                          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 shadow-2xs flex flex-col h-full">
                            <h4 className="text-xs font-black text-rose-700 tracking-wider uppercase border-b pb-2 flex items-center gap-1.5">
                              <Star className="h-4 w-4" />
                              한글 타자 최고 속도 MVP (각 학년 1명)
                            </h4>
                            
                            <div className="space-y-2.5 flex-1">
                              {monthlyKorSpeed.length === 0 ? (
                                <p className="text-center text-xs text-stone-400 py-8 font-medium">시상 결과가 없습니다.</p>
                              ) : (
                                monthlyKorSpeed.map((w, idx) => (
                                  <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-rose-50/40 border border-rose-100 flex-row text-xs">
                                    <div className="flex items-center gap-2">
                                      <span className="px-2 py-0.5 rounded-lg bg-rose-200 text-rose-800 text-[10px] font-black">
                                        {w.grade}학년 1위
                                      </span>
                                      <div>
                                        <p className="font-extrabold text-stone-900">{w.name}</p>
                                        <p className="text-[10px] text-stone-400">{w.grade}학년 {w.department} ({w.studentId})</p>
                                      </div>
                                    </div>
                                    <span className="font-mono text-sm text-rose-700 font-extrabold">{w.value}타</span>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>

                          {/* Kor growth */}
                          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 shadow-2xs flex flex-col h-full">
                            <h4 className="text-xs font-black text-emerald-800 tracking-wider uppercase border-b pb-2 flex items-center gap-1.5">
                              <TrendingUp className="h-4 w-4" />
                              한글 타자 최고 향상 MVP (각 학년 1명)
                            </h4>
                            
                            <div className="space-y-2.5 flex-1">
                              {monthlyKorGrowth.length === 0 ? (
                                <p className="text-center text-xs text-stone-400 py-8 font-medium">시상 결과가 없습니다.</p>
                              ) : (
                                monthlyKorGrowth.map((w, idx) => (
                                  <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-emerald-50/40 border border-emerald-100 flex-row text-xs">
                                    <div className="flex items-center gap-2">
                                      <span className="px-2 py-0.5 rounded-lg bg-emerald-200 text-emerald-800 text-[10px] font-black">
                                        {w.grade}학년 1위
                                      </span>
                                      <div>
                                        <p className="font-extrabold text-stone-900">{w.name}</p>
                                        <p className="text-[10px] text-stone-450">{w.grade}학년 {w.department} ({w.studentId})</p>
                                      </div>
                                    </div>
                                    <span className="text-right">
                                      <strong className="font-mono text-sm text-emerald-600 block">+{w.value}타 ▲</strong>
                                      <span className="text-[9.5px] text-emerald-700 font-medium block">
                                        {w.comparedMonth ? `${w.comparedMonth}(${w.prevSpeed}타) 대비` : '직전월 대비'}
                                      </span>
                                    </span>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>

                          {/* Eng Speed */}
                          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 shadow-2xs flex flex-col h-full">
                            <h4 className="text-xs font-black text-indigo-700 tracking-wider uppercase border-b pb-2 flex items-center gap-1.5">
                              <Star className="h-4 w-4" />
                              영어 타자 최고 속도 MVP (각 학년 1명)
                            </h4>
                            
                            <div className="space-y-2.5 flex-1">
                              {monthlyEngSpeed.length === 0 ? (
                                <p className="text-center text-xs text-stone-400 py-8 font-medium">시상 결과가 없습니다.</p>
                              ) : (
                                monthlyEngSpeed.map((w, idx) => (
                                  <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-indigo-50/40 border border-indigo-100 flex-row text-xs">
                                    <div className="flex items-center gap-2">
                                      <span className="px-2 py-0.5 rounded-lg bg-indigo-200 text-indigo-850 text-[10px] font-black">
                                        {w.grade}학년 1위
                                      </span>
                                      <div>
                                        <p className="font-extrabold text-stone-900">{w.name}</p>
                                        <p className="text-[10px] text-stone-400">{w.grade}학년 {w.department} ({w.studentId})</p>
                                      </div>
                                    </div>
                                    <span className="font-mono text-sm text-indigo-700 font-extrabold">{w.value}타</span>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>

                          {/* Eng growth */}
                          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 shadow-2xs flex flex-col h-full">
                            <h4 className="text-xs font-black text-emerald-800 tracking-wider uppercase border-b pb-2 flex items-center gap-1.5">
                              <TrendingUp className="h-4 w-4" />
                              영어 타자 최고 향상 MVP (각 학년 1명)
                            </h4>
                            
                            <div className="space-y-2.5 flex-1">
                              {monthlyEngGrowth.length === 0 ? (
                                <p className="text-center text-xs text-stone-400 py-8 font-medium">시상 결과가 없습니다.</p>
                              ) : (
                                monthlyEngGrowth.map((w, idx) => (
                                  <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-emerald-50/40 border border-emerald-100 flex-row text-xs">
                                    <div className="flex items-center gap-2">
                                      <span className="px-2 py-0.5 rounded-lg bg-emerald-200 text-emerald-800 text-[10px] font-black">
                                        {w.grade}학년 1위
                                      </span>
                                      <div>
                                        <p className="font-extrabold text-stone-900">{w.name}</p>
                                        <p className="text-[10px] text-stone-455">{w.grade}학년 {w.department} ({w.studentId})</p>
                                      </div>
                                    </div>
                                    <span className="text-right">
                                      <strong className="font-mono text-sm text-emerald-600 block">+{w.value}타 ▲</strong>
                                      <span className="text-[9.5px] text-emerald-700 font-medium block">
                                        {w.comparedMonth ? `${w.comparedMonth}(${w.prevSpeed}타) 대비` : '직전월 대비'}
                                      </span>
                                    </span>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>

                        </div>
                      )}
                    </div>

                    {/* Candidate Pools for inspection (총 12개 순위 리스트 관리 - 4개 부문 각 Top 5) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      
                      {/* Pool 1: Korean Speed Top 5 */}
                    <div className="bg-white rounded-2xl border border-stone-200/60 p-5 space-y-3.5 shadow-2xs">
                      <h4 className="text-xs font-black text-stone-850 border-b pb-2 flex justify-between items-center">
                        <span>한글 최고 속도 부문 후보 (Top 5)</span>
                        <span className="text-[10px] text-slate-400 font-semibold">최고 속도</span>
                      </h4>
                      <div className="space-y-2">
                        {monthlyDataHistory[selectedMonth].rawCandidates.korSpeed.slice(0, 5).map((c, idx) => {
                          const isPastWinner = monthlyDataHistory[selectedMonth].blacklistAtStart.has(cleanStudentId(c.studentId) + "_한글 최고 속도");
                          const isMatchedWinner = monthlyDataHistory[selectedMonth].winners.some(w => w.studentId === c.studentId && (w.reason.includes('한글 최고 속도') || w.reason.includes('한글 타자 최고 속도')));
                          
                          return (
                            <div key={idx} className={`flex items-center justify-between p-2 rounded-lg text-xs ${isMatchedWinner ? 'bg-indigo-50/70 border border-indigo-200 font-bold' : 'bg-stone-50 border border-stone-150'}`}>
                              <span className="flex items-center gap-1.5">
                                <span className="font-semibold text-stone-400">#{idx+1}</span>
                                <span className={isPastWinner ? 'line-through text-stone-400' : 'text-stone-800'}>{c.name}({c.studentId})</span>
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-rose-600 font-bold">{c.value}타</span>
                                {isPastWinner && <span className="text-[9px] bg-slate-100 text-slate-500 font-bold border rounded px-1">제외(기존 MVP) ⏭️</span>}
                                {isMatchedWinner && <span className="text-[9px] bg-indigo-100 text-indigo-700 font-black border border-indigo-200 rounded px-1">🏆선정</span>}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Pool 2: English Speed Top 5 */}
                    <div className="bg-white rounded-2xl border border-stone-200/60 p-5 space-y-3.5 shadow-2xs">
                      <h4 className="text-xs font-black text-stone-850 border-b pb-2 flex justify-between items-center">
                        <span>영어 최고 속도 부문 후보 (Top 5)</span>
                        <span className="text-[10px] text-slate-400 font-semibold">최고 속도</span>
                      </h4>
                      <div className="space-y-2">
                        {monthlyDataHistory[selectedMonth].rawCandidates.engSpeed.slice(0, 5).map((c, idx) => {
                          const isPastWinner = monthlyDataHistory[selectedMonth].blacklistAtStart.has(cleanStudentId(c.studentId) + "_영어 최고 속도");
                          const isMatchedWinner = monthlyDataHistory[selectedMonth].winners.some(w => w.studentId === c.studentId && (w.reason.includes('영어 최고 속도') || w.reason.includes('영어 타자 최고 속도')));
                          
                          return (
                            <div key={idx} className={`flex items-center justify-between p-2 rounded-lg text-xs ${isMatchedWinner ? 'bg-indigo-50/70 border border-indigo-200 font-bold' : 'bg-stone-50 border border-stone-150'}`}>
                              <span className="flex items-center gap-1.5">
                                <span className="font-semibold text-stone-400">#{idx+1}</span>
                                <span className={isPastWinner ? 'line-through text-stone-400' : 'text-stone-800'}>{c.name}({c.studentId})</span>
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-purple-700 font-bold">{c.value}타</span>
                                {isPastWinner && <span className="text-[9px] bg-slate-100 text-slate-500 font-bold border rounded px-1">제외(기존 MVP) ⏭️</span>}
                                {isMatchedWinner && <span className="text-[9px] bg-indigo-100 text-indigo-700 font-black border border-indigo-200 rounded px-1">🏆선정</span>}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Pool 3: Korean Growth Top 5 */}
                    <div className="bg-white rounded-2xl border border-stone-200/60 p-5 space-y-3.5 shadow-2xs">
                      <h4 className="text-xs font-black text-stone-850 border-b pb-2 flex justify-between items-center">
                        <span>한글 타자 최고 향상 후보 (Top 5)</span>
                        <span className="text-[9.2px] text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">당월 - 직전월 (연속 응시자만)</span>
                      </h4>
                      <div className="space-y-2">
                        {selectedMonth === '5월' ? (
                          <p className="text-center text-xs text-stone-400 py-6 leading-relaxed">
                            향상도는 6월부터 시상이 가능합니다.<br/>(5월은 대상자 없음)
                          </p>
                        ) : (
                          monthlyDataHistory[selectedMonth].rawCandidates.korGrowth.slice(0, 5).map((c, idx) => {
                            const isPastWinner = monthlyDataHistory[selectedMonth].blacklistAtStart.has(cleanStudentId(c.studentId) + "_한글 최고 향상도");
                            const isMatchedWinner = monthlyDataHistory[selectedMonth].winners.some(w => w.studentId === c.studentId && (w.reason.includes('한글 최고 향상도') || w.reason.includes('한글 최고 향상')));
                            
                            return (
                              <div key={idx} className={`flex items-center justify-between p-2 rounded-lg text-xs ${isMatchedWinner ? 'bg-indigo-50/70 border border-indigo-200 font-bold' : 'bg-stone-50 border border-stone-150'}`}>
                                <span className="flex items-center gap-1.5">
                                  <span className="font-semibold text-stone-400">#{idx+1}</span>
                                  <span className={isPastWinner ? 'line-through text-stone-400' : 'text-stone-800'}>{c.name}({c.studentId})</span>
                                </span>
                                <div className="flex items-center gap-2">
                                  <div className="text-right">
                                    <span className="font-mono text-emerald-600 font-bold block">+{c.value}타 성장</span>
                                    {c.comparedMonth && <span className="text-[9px] text-stone-400 font-mono block">({c.comparedMonth} {c.prevSpeed}타 대비)</span>}
                                  </div>
                                  {isPastWinner && <span className="text-[9px] bg-slate-100 text-slate-500 font-bold border rounded px-1">제외(기존 MVP)⏭️</span>}
                                  {isMatchedWinner && <span className="text-[9px] bg-indigo-100 text-indigo-700 font-black border border-indigo-200 rounded px-1">🏆선정</span>}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* Pool 4: English Growth Top 5 */}
                    <div className="bg-white rounded-2xl border border-stone-200/60 p-5 space-y-3.5 shadow-2xs">
                      <h4 className="text-xs font-black text-stone-850 border-b pb-2 flex justify-between items-center">
                        <span>영어 타자 최고 향상 후보 (Top 5)</span>
                        <span className="text-[9.2px] text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">당월 - 직전월 (연속 응시자만)</span>
                      </h4>
                      <div className="space-y-2">
                        {selectedMonth === '5월' ? (
                          <p className="text-center text-xs text-stone-400 py-6 leading-relaxed">
                            향상도는 6월부터 시상이 가능합니다.<br/>(5월은 대상자 없음)
                          </p>
                        ) : (
                          monthlyDataHistory[selectedMonth].rawCandidates.engGrowth.slice(0, 5).map((c, idx) => {
                            const isPastWinner = monthlyDataHistory[selectedMonth].blacklistAtStart.has(cleanStudentId(c.studentId) + "_영어 최고 향상도");
                            const isMatchedWinner = monthlyDataHistory[selectedMonth].winners.some(w => w.studentId === c.studentId && (w.reason.includes('영어 최고 향상도') || w.reason.includes('영어 최고 향상')));
                            
                            return (
                              <div key={idx} className={`flex items-center justify-between p-2 rounded-lg text-xs ${isMatchedWinner ? 'bg-indigo-50/70 border border-indigo-200 font-bold' : 'bg-stone-50 border border-stone-150'}`}>
                                <span className="flex items-center gap-1.5">
                                  <span className="font-semibold text-stone-400">#{idx+1}</span>
                                  <span className={isPastWinner ? 'line-through text-stone-400' : 'text-stone-800'}>{c.name}({c.studentId})</span>
                                </span>
                                <div className="flex items-center gap-2">
                                  <div className="text-right">
                                    <span className="font-mono text-emerald-600 font-bold block">+{c.value}타 성장</span>
                                    {c.comparedMonth && <span className="text-[9px] text-stone-400 font-mono block">({c.comparedMonth} {c.prevSpeed}타 대비)</span>}
                                  </div>
                                  {isPastWinner && <span className="text-[9px] bg-slate-100 text-slate-500 font-bold border rounded px-1">제외(기존 MVP)⏭️</span>}
                                  {isMatchedWinner && <span className="text-[9px] bg-indigo-100 text-indigo-700 font-black border border-indigo-200 rounded px-1">🏆선정</span>}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            </div>
          )}



          {/* 🟢 TAB 3: CUMULATIVE MAIN SEMESTER AWARDS (NO EXCLUSIONS) */}
          {activeTab === 'final_awards' && (
            <div className="space-y-6 animate-fade-in">
              
              <div className="bg-gradient-to-r from-indigo-900 to-slate-900 text-white rounded-2xl p-6 sm:p-8 space-y-4 relative overflow-hidden">
                <div className="absolute -top-10 -right-10 w-44 h-44 bg-indigo-500/20 rounded-full blur-2xl" />
                <div className="space-y-1">
                  <span className="text-amber-400 text-xs font-black uppercase tracking-widest flex items-center gap-1">
                    <Trophy className="h-4 w-4 animate-bounce" />
                    2026학년도 타자 챌린지 (5월~10월)
                  </span>
                  <h3 className="text-xl sm:text-2xl font-black tracking-tight">명예의 전당</h3>
                  <p className="text-slate-300 text-xs max-w-2xl leading-relaxed font-medium">
                    2026학년도 타자 챌린지 각 분야 최고 학생을 선발합니다.<br/>
                    💡 <strong>최고 향상 산정 방식:</strong> 중간에 결시 없이 꾸준히 참석한 학생만을 대상으로 하며, 최초 기록(전입 시 첫 응시 기록) 대비 최고 타수까지의 향상폭이 가장 큰 학생을 선발합니다. (중간 결시가 있는 경우 대상 제외)
                  </p>
                </div>
              </div>

              {/* Master Board Grid: 2x2 flat grid to ensure perfectly matched heights across columns */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* Kor Speed */}
                <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 shadow-2xs flex flex-col h-full">
                  <h4 className="text-xs font-black text-rose-700 tracking-wider uppercase border-b pb-2 flex items-center gap-1.5">
                    <Star className="h-4 w-4" />
                    한글 타자 최고 속도 (각 학년 1명)
                  </h4>

                  <div className="space-y-2.5 flex-1">
                    {cumulativeFinalAwards.korSpeed.map((s, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-rose-50/40 border border-rose-100 flex-row text-xs">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-lg bg-rose-200 text-rose-800 text-[10px] font-black">
                            {s.grade}학년 1위
                          </span>
                          <div>
                            <p className="font-extrabold text-stone-900">{s.name}</p>
                            <p className="text-[10px] text-stone-400">{s.grade}학년 {s.department}</p>
                          </div>
                        </div>
                        <span className="font-mono text-sm text-rose-700 font-extrabold">{s.value}타</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Kor growth */}
                <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 shadow-2xs flex flex-col h-full">
                  <h4 className="text-xs font-black text-emerald-800 tracking-wider uppercase border-b pb-2 flex items-center gap-1.5">
                    <TrendingUp className="h-4 w-4" />
                    한글 타자 최고 향상 (각 학년 1명)
                  </h4>

                  <div className="space-y-2.5 flex-1">
                    {cumulativeFinalAwards.korGrowth.length === 0 ? (
                      <p className="text-center text-xs text-stone-400 py-8 leading-normal">6월부터 제공 가능합니다.</p>
                    ) : (
                      cumulativeFinalAwards.korGrowth.map((s, idx) => (
                        <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-emerald-50/40 border border-emerald-100 flex-row text-xs">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-lg bg-emerald-200 text-emerald-800 text-[10px] font-black">
                              {s.grade}학년 1위
                            </span>
                            <div>
                              <p className="font-extrabold text-stone-900">{s.name}</p>
                              <p className="text-[10px] text-stone-450">{s.grade}학년 {s.department}</p>
                            </div>
                          </div>
                          <span className="text-right">
                            <strong className="font-mono text-sm text-emerald-600 block">+{s.value}타 ▲</strong>
                            <span className="text-[9.5px] text-emerald-750 font-medium block">
                              {s.initialMonth} 최초({s.initialSpeed}타) ➡️ 최고({s.maxSpeed}타)
                            </span>
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Eng Speed */}
                <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 shadow-2xs flex flex-col h-full">
                  <h4 className="text-xs font-black text-indigo-700 tracking-wider uppercase border-b pb-2 flex items-center gap-1.5">
                    <Star className="h-4 w-4" />
                    영어 타자 최고 속도 (각 학년 1명)
                  </h4>

                  <div className="space-y-2.5 flex-1">
                    {cumulativeFinalAwards.engSpeed.map((s, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-indigo-50/40 border border-indigo-100 flex-row text-xs">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-lg bg-indigo-200 text-indigo-850 text-[10px] font-black">
                            {s.grade}학년 1위
                          </span>
                          <div>
                            <p className="font-extrabold text-stone-900">{s.name}</p>
                            <p className="text-[10px] text-stone-400">{s.grade}학년 {s.department}</p>
                          </div>
                        </div>
                        <span className="font-mono text-sm text-indigo-700 font-extrabold">{s.value}타</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Eng growth */}
                <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 shadow-2xs flex flex-col h-full">
                  <h4 className="text-xs font-black text-emerald-800 tracking-wider uppercase border-b pb-2 flex items-center gap-1.5">
                    <TrendingUp className="h-4 w-4" />
                    영어 타자 최고 향상 (각 학년 1명)
                  </h4>

                  <div className="space-y-2.5 flex-1">
                    {cumulativeFinalAwards.engGrowth.length === 0 ? (
                      <p className="text-center text-xs text-stone-400 py-8 leading-normal">6월부터 제공 가능합니다.</p>
                    ) : (
                      cumulativeFinalAwards.engGrowth.map((s, idx) => (
                        <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-emerald-50/40 border border-emerald-100 flex-row text-xs">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-lg bg-emerald-200 text-emerald-800 text-[10px] font-black">
                              {s.grade}학년 1위
                            </span>
                            <div>
                              <p className="font-extrabold text-stone-900">{s.name}</p>
                              <p className="text-[10px] text-stone-450">{s.grade}학년 {s.department}</p>
                            </div>
                          </div>
                          <span className="text-right">
                            <strong className="font-mono text-sm text-emerald-600 block">+{s.value}타 ▲</strong>
                            <span className="text-[9.5px] text-emerald-750 font-medium block">
                              {s.initialMonth} 최초({s.initialSpeed}타) ➡️ 최고({s.maxSpeed}타)
                            </span>
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

              </div>

            </div>
          )}

          {/* 📈 TAB 4: TIME-SERIES GROWTH LINE RADIAL GRID */}
          {activeTab === 'growth_trends' && (
            <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-6 shadow-xs animate-fade-in">
              <div className="flex justify-between items-center pb-2 border-b">
                <div>
                  <h4 className="text-xs font-black text-stone-900 tracking-wider uppercase font-sans">
                    인비 타자 챌린지 전교생 효과 분석
                  </h4>
                  <p className="text-[10px] text-stone-400 font-medium font-sans">학생들의 성장을 그래프 흐름으로 확인할 수 있십니다.</p>
                </div>
                <span className="inline-flex items-center gap-1 bg-emerald-55 text-emerald-700 text-[9px] border px-2.5 py-1 rounded-lg font-black font-sans">
                  인비 챌린지 검정 효과 분석 입증용 🚀
                </span>
              </div>

              {/* Graphical Plot container */}
              {growthTrendsTimeline.length === 0 ? (
                <div className="text-center py-16 text-stone-400 text-xs font-sans">
                  각 월의 MVP 마감 처리를 완료하면 성장 그래프가 활성화됩니다.
                </div>
              ) : (
                <div className="space-y-6">
                  
                  {/* Interactive Indicator */}
                  <div className="p-3.5 bg-indigo-50 border border-indigo-100 rounded-xl text-xs flex flex-col md:flex-row md:justify-between md:items-center gap-2 text-[11px] font-medium leading-relaxed font-sans text-indigo-900/90">
                    <p>
                      💡 <strong>전교생 분석 결과:</strong> 
                      {growthTrendsTimeline.length === 1 ? (
                        <>
                          현재 <strong className="text-indigo-650 mx-1 font-sans">{growthTrendsTimeline[0].month}</strong> 데이터가 마감되었습니다. 
                          평균 속도는 한글 <strong className="text-indigo-650 mx-1 font-mono font-bold">{growthTrendsTimeline[0].korAvg}타</strong>, 
                          영어 <strong className="text-indigo-650 mx-1 font-mono font-bold">{growthTrendsTimeline[0].engAvg}타</strong>입니다. 
                          다음 달 MVP 마감을 완료하면 본격적인 지속 성장 추이가 시각화됩니다!
                        </>
                      ) : (
                        <>
                          5월 도입 이래, 평균 한글 타수는 
                          <strong className="text-indigo-650 mx-1 font-mono font-bold">
                            {growthTrendsTimeline[0].korAvg}타 ➡️ {growthTrendsTimeline[growthTrendsTimeline.length - 1].korAvg}타
                          </strong> 
                          ({growthTrendsTimeline[growthTrendsTimeline.length - 1].korAvg - growthTrendsTimeline[0].korAvg}타 우상향), 
                          영어 타수는 
                          <strong className="text-indigo-650 mx-1 font-mono font-bold">
                            {growthTrendsTimeline[0].engAvg}타 ➡️ {growthTrendsTimeline[growthTrendsTimeline.length - 1].engAvg}타
                          </strong> 
                          ({growthTrendsTimeline[growthTrendsTimeline.length - 1].engAvg - growthTrendsTimeline[0].engAvg}타 우상향)으로 집계되었습니다. 
                          학생들이 성장한 결과를 확인할 수 있습니다.
                        </>
                      )}
                    </p>
                  </div>

                  {/* 2-Column Bento Layout for Trend Graph & May baseline analysis stats */}
                  {/* 2-Column Bento Layout for Trend Graph & May baseline analysis stats */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    
                    {/* Left/Middle Column: Beautiful SVG growth trend graph - Styled EXACTLY like the Student Typing chart */}
                    <div id="growth-hybrid-graph-container" className="lg:col-span-2 relative bg-white border border-emerald-100 rounded-3xl p-6 shadow-sm bg-linear-to-b from-white to-emerald-50/5 flex flex-col justify-between select-none">
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
                        <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5 font-sans">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
                          인비 타자 챌린지 훈련 효과 추이 분석
                        </h4>
                        <div className="flex flex-wrap items-center gap-4">
                          <span className="text-xs font-sans font-bold flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-green-600 inline-block"></span>
                            한글 평균
                          </span>
                          <span className="text-xs font-sans font-bold flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span>
                            영어 평균
                          </span>
                          <span className="text-xs text-slate-500 font-mono font-bold bg-slate-50/80 border border-slate-150 px-2 py-0.5 rounded-lg shrink-0">
                            기간: {growthTrendsTimeline.length}개월
                          </span>
                        </div>
                      </div>

                      <div className="relative w-full overflow-hidden flex-1 min-h-[220px] mt-2">
                        {(() => {
                          const chartWidth = 500;
                          const chartHeight = 220;
                          const paddingLeft = 45;
                          const paddingRight = 20;
                          const paddingTop = 25;
                          const paddingBottom = 30;

                          const graphWidth = chartWidth - paddingLeft - paddingRight;
                          const graphHeight = chartHeight - paddingTop - paddingBottom;

                          const allSpeeds = [
                            ...growthTrendsTimeline.map(t => t.korAvg),
                            ...growthTrendsTimeline.map(t => t.engAvg)
                          ];
                          const maxSpeedValue = Math.max(...allSpeeds, 100);
                          const minSpeedValue = 0;

                          const yAxisTicksCount = 4;
                          const rawInterval = maxSpeedValue / yAxisTicksCount;
                          const yInterval = Math.ceil(rawInterval / 20) * 20;
                          const yMax = yInterval * yAxisTicksCount;

                          const getX = (index: number) => {
                            if (growthTrendsTimeline.length <= 1) return paddingLeft + graphWidth / 2;
                            return paddingLeft + (index / (growthTrendsTimeline.length - 1)) * graphWidth;
                          };

                          const getY = (speed: number) => {
                            const ratio = (speed - minSpeedValue) / (yMax - minSpeedValue);
                            return paddingTop + graphHeight - ratio * graphHeight;
                          };

                          const korPoints = growthTrendsTimeline.map((t, idx) => ({
                            x: getX(idx),
                            y: getY(t.korAvg),
                            month: t.month,
                            speed: t.korAvg
                          }));

                          const engPoints = growthTrendsTimeline.map((t, idx) => ({
                            x: getX(idx),
                            y: getY(t.engAvg),
                            month: t.month,
                            speed: t.engAvg
                          }));

                          let korLineD = '';
                          let korAreaD = '';
                          let engLineD = '';
                          let engAreaD = '';

                          if (korPoints.length > 0) {
                            korLineD = `M ${korPoints[0].x} ${korPoints[0].y} ` + korPoints.slice(1).map(p => `L ${p.x} ${p.y}`).join(' ');
                            korAreaD = `${korLineD} L ${korPoints[korPoints.length - 1].x} ${paddingTop + graphHeight} L ${korPoints[0].x} ${paddingTop + graphHeight} Z`;
                          }

                          if (engPoints.length > 0) {
                            engLineD = `M ${engPoints[0].x} ${engPoints[0].y} ` + engPoints.slice(1).map(p => `L ${p.x} ${p.y}`).join(' ');
                            engAreaD = `${engLineD} L ${engPoints[engPoints.length - 1].x} ${paddingTop + graphHeight} L ${engPoints[0].x} ${paddingTop + graphHeight} Z`;
                          }

                          return (
                            <svg 
                              viewBox={`0 0 ${chartWidth} ${chartHeight}`} 
                              className="w-full h-auto overflow-visible select-none"
                            >
                              <defs>
                                <linearGradient id="kor-area-grad-teacher" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor="#16a34a" stopOpacity="0.12" />
                                  <stop offset="100%" stopColor="#16a34a" stopOpacity="0.00" />
                                </linearGradient>
                                <linearGradient id="eng-area-grad-teacher" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.12" />
                                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.00" />
                                </linearGradient>
                              </defs>

                              {/* 1. Y축 보조 눈금선 및 숫자 */}
                              {Array.from({ length: yAxisTicksCount + 1 }).map((_, idx) => {
                                const tickValue = idx * yInterval;
                                const yPos = getY(tickValue);
                                return (
                                  <g key={`y-guide-${idx}`} className="opacity-70">
                                    <line 
                                      x1={paddingLeft} 
                                      y1={yPos} 
                                      x2={chartWidth - paddingRight} 
                                      y2={yPos} 
                                      stroke="#f1f5f9" 
                                      strokeWidth="1"
                                      strokeDasharray="4 4"
                                    />
                                    <text 
                                      x={paddingLeft - 8} 
                                      y={yPos + 3.5} 
                                      textAnchor="end" 
                                      className="fill-gray-400 font-mono text-[9px] font-medium"
                                    >
                                      {tickValue}
                                    </text>
                                  </g>
                                );
                              })}

                              {/* 2. 그라데이션 면적 채우기 */}
                              {korAreaD && (
                                <path 
                                  d={korAreaD} 
                                  fill="url(#kor-area-grad-teacher)" 
                                />
                              )}
                              {engAreaD && (
                                <path 
                                  d={engAreaD} 
                                  fill="url(#eng-area-grad-teacher)" 
                                />
                              )}

                              {/* 3. 트렌드 선 그리기 */}
                              {korLineD && (
                                <path 
                                  d={korLineD} 
                                  fill="none" 
                                  stroke="#16a34a" 
                                  strokeWidth="3" 
                                  strokeLinecap="round" 
                                  strokeLinejoin="round"
                                />
                              )}
                              {engLineD && (
                                <path 
                                  d={engLineD} 
                                  fill="none" 
                                  stroke="#10b981" 
                                  strokeWidth="3" 
                                  strokeLinecap="round" 
                                  strokeLinejoin="round"
                                />
                              )}

                              {/* 4. 노드 매핑 및 X축 레이블 */}
                              {korPoints.map((p, idx) => {
                                const ep = engPoints[idx];
                                return (
                                  <g key={`month-nodes-${idx}`} className="group">
                                    {/* X축 월 텍스트 표시 */}
                                    <text 
                                      x={p.x} 
                                      y={paddingTop + graphHeight + 16} 
                                      textAnchor="middle" 
                                      className="fill-gray-400 font-sans text-[10px] font-bold"
                                    >
                                      {p.month === '5월' ? '5월 (도입)' : p.month}
                                    </text>

                                    {/* Korean Node Circles & Text (Offset upward) */}
                                    <circle 
                                      cx={p.x} 
                                      cy={p.y} 
                                      r="4" 
                                      fill="#ffffff" 
                                      stroke="#16a34a" 
                                      strokeWidth="2" 
                                    />
                                    <text 
                                      x={p.x} 
                                      y={p.y - 8} 
                                      textAnchor="middle" 
                                      className="fill-green-700 font-mono text-[9px] font-black"
                                    >
                                      {p.speed}
                                    </text>

                                    {/* English Node Circles & Text (Offset downward) */}
                                    {ep && (
                                      <g>
                                        <circle 
                                          cx={ep.x} 
                                          cy={ep.y} 
                                          r="4" 
                                          fill="#ffffff" 
                                          stroke="#10b981" 
                                          strokeWidth="2" 
                                        />
                                        <text 
                                          x={ep.x} 
                                          y={ep.y + 11} 
                                          textAnchor="middle" 
                                          className="fill-emerald-700 font-mono text-[9px] font-black"
                                        >
                                          {ep.speed}
                                        </text>
                                      </g>
                                    )}
                                  </g>
                                );
                              })}

                              {/* 바닥 축 기초선 */}
                              <line 
                                x1={paddingLeft} 
                                y1={paddingTop + graphHeight} 
                                x2={chartWidth - paddingRight} 
                                y2={paddingTop + graphHeight} 
                                stroke="#e2e8f0" 
                                strokeWidth="1.5"
                              />
                            </svg>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Right Column: Monthly Analysis Widgets */}
                    <div id="monthly-analysis-widgets-sidebar" className="space-y-4">
                      {growthTrendsTimeline.map((t) => {
                        const isMay = t.month === '5월';
                        const mStats = allMonthsStats[t.month] || { num1: 0, num2: 0, num3: 0, certifiedCount: 0, totalCount: 1 };
                        const totalCount = mStats.totalCount || 1;
                        const ratioOfTotalValue = Math.round((mStats.certifiedCount / totalCount) * 100);
                        const num1 = mStats.num1;
                        const num2 = mStats.num2;
                        const num3 = mStats.num3;

                        return (
                          <div 
                            key={t.month} 
                            className="bg-gradient-to-br from-indigo-50/40 to-stone-50 border border-stone-200/85 rounded-2xl p-4 space-y-4 flex flex-col justify-between shadow-2xs"
                          >
                            <div className="space-y-2.5">
                              <div className="flex items-center gap-1.5 pb-1 border-b border-indigo-100/60">
                                <span className="text-xs">📅</span>
                                <h5 className="text-[11.5px] font-black text-slate-800 uppercase tracking-wider font-sans">
                                  {isMay ? '도입월(현재 5월) 실적 결과 심층 분석' : `${t.month} 실적 결과 심층 분석`}
                                </h5>
                              </div>

                              <p className="text-[11px] text-stone-500 leading-relaxed font-sans">
                                {isMay ? (
                                  <>프로그램 도입 시점인 <strong>5월 검정 결과</strong>는 타자 실력의 기준 역할을 하며, 성장 곡선의 시작 좌표가 됩니다.</>
                                ) : (
                                  <><strong>{t.month} 마감 결과</strong> 기준, 학생들의 전반적인 타수 향상과 누적 급수 인증 획득률 현황입니다.</>
                                )}
                              </p>

                              {/* Key Metrics Indicators */}
                              <div className="grid grid-cols-2 gap-2 font-sans">
                                <div className="p-2.5 bg-white border border-stone-150 rounded-xl">
                                  <span className={`text-[9.5px] font-bold block ${isMay ? 'text-purple-600' : 'text-emerald-600'}`}>{t.month} 한글 평균</span>
                                  <span className="text-sm font-black font-mono text-slate-900">
                                    {t.korAvg}타
                                  </span>
                                </div>
                                <div className="p-2.5 bg-white border border-stone-150 rounded-xl">
                                  <span className={`text-[9.5px] font-bold block ${isMay ? 'text-indigo-600' : 'text-teal-600'}`}>{t.month} 영어 평균</span>
                                  <span className="text-sm font-black font-mono text-slate-900">
                                    {t.engAvg}타
                                  </span>
                                </div>
                              </div>

                              {/* 급수 취득 비중 */}
                              <div className="p-3 bg-white border border-stone-150 rounded-xl space-y-1.5 font-sans">
                                <span className="text-[10px] font-extrabold text-stone-500 block">🏆 {t.month} 누적 인증 통과 비율</span>
                                <div className="space-y-1 text-[10px]">
                                  <div className="flex justify-between items-center text-stone-700">
                                    <span>{t.month} 누적 인증서 취득</span>
                                    <span className="font-extrabold font-mono text-stone-900">{mStats.certifiedCount}명 ({ratioOfTotalValue}%)</span>
                                  </div>
                                  <div className="w-full bg-stone-100 h-1.5 rounded-full overflow-hidden mt-0.5">
                                    <div className={`${isMay ? 'bg-indigo-600' : 'bg-emerald-600'} h-full rounded-full`} style={{ width: `${ratioOfTotalValue}%` }} />
                                  </div>
                                  <div className="flex justify-between text-[8.5px] text-stone-400 font-bold pt-1">
                                    <span>1급: {num1}명</span>
                                    <span>2급: {num2}명</span>
                                    <span>3급: {num3}명</span>
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="text-[9.5px] font-bold text-stone-400 bg-stone-100/50 p-2 rounded-lg font-sans border border-dashed text-center">
                              {isMay ? '✔️ 5월 기준 결과는 매칭 필터의 기준축입니다.' : `✔️ ${t.month} 마감 데이터 분석 완료`}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                  </div>
                </div>
              )}
            </div>
          )}

              {/* 📊 TAB 5: INTEGRATED RESULTS PANEL BY GRADE & DEPT */}
              {activeTab === 'integrated_stats' && (
                <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-6 shadow-xs animate-fade-in">
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 pb-3 border-b border-stone-100">
                    <div>
                      <h4 className="text-sm font-black text-stone-900 tracking-wider uppercase">
                        학년·학과 전체 현황
                      </h4>
                      <p className="text-[10.5px] text-stone-400 font-medium">학년·학과별 평균 현황 및 랭킹을 모니터링하고 가공 가능한 엑셀 통합 시트로 내려받을 수 있습니다.</p>
                    </div>
                    <div className="shrink-0 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          exportIntegratedAnalyticsWorkbook({
                            students: studentCertificates,
                            englishDb,
                            koreanDb,
                            sortedMonths,
                            integratedStats,
                            aggregateStats,
                            allMonthsStats,
                            monthlyDataHistory,
                            mvpLocks,
                            cumulativeFinalAwards,
                            monthlyCertifiedUpgradeMap: monthlyCertifiedRoster.upgrade,
                            nameMismatchList
                          });
                          setExcelDownloaded(true);
                          setTimeout(() => setExcelDownloaded(false), 2500);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-sans text-[11px] font-black transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                        <span>통합 엑셀 시트 내려받기</span>
                      </button>
                    </div>
                  </div>

                  {/* 👑 학년·학과별 최고 타수 평균 랭킹 (재적 인원 기준) */}
                  <div className="bg-amber-50/50 border border-amber-200/65 rounded-2xl p-5 space-y-2 text-xs">
                    <span className="font-black text-amber-850 flex items-center gap-1.5 uppercase font-sans">
                      <Trophy className="h-4 w-4 text-amber-600 animate-bounce" />
                      ★ 학급별 평균 랭킹 
                    </span>
                    <p className="text-[11.2px] text-amber-800 font-medium leading-relaxed font-sans">
                      각 학생의 <strong>전체 기간 최고 타수</strong>를 기준으로 계산한 반별 평균 랭킹입니다. 한글(150타 이상), 영어(100타 이상) 급수 취득 비율이 개별 표시되며 실제 참여 대상만 포함되어 있습니다.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 bg-stone-50/40 p-4 border border-stone-150 rounded-2xl">
                    
                    {/* 1. Korean Rankings (Purple) */}
                    <div className="bg-white rounded-xl border border-purple-200/60 p-5 space-y-3.5 shadow-2xs">
                      <div className="flex justify-between items-center pb-2 border-b border-purple-100">
                        <h4 className="text-xs font-black text-purple-900 tracking-wider uppercase flex items-center gap-1.5">
                          <Trophy className="h-3.5 w-3.5 text-purple-600 animate-pulse" />
                          한글 타자 학급 순위 (최고 타수 평균)
                        </h4>
                      </div>

                      <div className="divide-y divide-purple-100 max-h-[380px] overflow-y-auto pr-1 space-y-2.5 font-sans">
                        {aggregateStats.korRankings.map((item, idx) => {
                          const medalEmoji = idx === 0 ? '👑' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : '';
                          return (
                            <div key={idx} className="pt-2.5 first:pt-0 space-y-1">
                              <div className="flex justify-between items-center text-xs">
                                <span className="flex items-center gap-1.5">
                                  <span className={`w-5 h-5 rounded-md border text-[10px] font-black flex items-center justify-center ${
                                    idx === 0 ? 'bg-purple-100 border-purple-200 text-purple-800' : 
                                    idx === 1 ? 'bg-slate-100 border-slate-200 text-slate-750' : 
                                    idx === 2 ? 'bg-orange-50 border-orange-100 text-orange-750' : 
                                    'bg-stone-50 border-stone-150 text-stone-600'
                                  }`}>
                                    {idx + 1}
                                  </span>
                                  <span className="font-black text-stone-850 text-[12px] font-sans">
                                    {item.displayName} {medalEmoji}
                                  </span>
                                </span>
                                <span className="font-mono font-extrabold text-purple-700 bg-purple-55 px-2 py-0.5 rounded border border-purple-100/70 text-[11px]">
                                  평균: {item.korSpeedAvg}타
                                </span>
                              </div>

                              <div className="h-1.5 w-full bg-slate-100 border border-slate-150 rounded-full overflow-hidden font-sans">
                                <div 
                                  className={`h-full rounded-full transition-all duration-500 bg-purple-600`} 
                                  style={{ width: `${Math.min(100, (item.korSpeedAvg / 450) * 100)}%` }}
                                />
                              </div>

                              <div className="flex justify-between text-[10px] text-stone-450 font-mono pl-6 font-sans">
                                <span className="font-sans font-bold">재적 인원: {item.total}명</span>
                                <span className="text-purple-600 font-extrabold font-sans">한글 급수 취득 비율: {item.korRate}%</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* 2. English Rankings (Indigo) */}
                    <div className="bg-white rounded-xl border border-indigo-200/60 p-5 space-y-3.5 shadow-2xs">
                      <div className="flex justify-between items-center pb-2 border-b border-indigo-100">
                        <h4 className="text-xs font-black text-indigo-900 tracking-wider uppercase flex items-center gap-1.5">
                          <Trophy className="h-3.5 w-3.5 text-indigo-600 animate-pulse" />
                          영어 타자 학급 순위 (최고 타수 평균)
                        </h4>
                      </div>

                      <div className="divide-y divide-indigo-100 max-h-[380px] overflow-y-auto pr-1 space-y-2.5 font-sans">
                        {aggregateStats.engRankings.map((item, idx) => {
                          const medalEmoji = idx === 0 ? '👑' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : '';
                          return (
                            <div key={idx} className="pt-2.5 first:pt-0 space-y-1 font-sans">
                              <div className="flex justify-between items-center text-xs">
                                <span className="flex items-center gap-1.5 font-sans">
                                  <span className={`w-5 h-5 rounded-md border text-[10px] font-black flex items-center justify-center ${
                                    idx === 0 ? 'bg-indigo-100 border-indigo-200 text-indigo-800' : 
                                    idx === 1 ? 'bg-slate-100 border-slate-200 text-slate-750' : 
                                    idx === 2 ? 'bg-orange-50 border-orange-100 text-orange-750' : 
                                    'bg-stone-50 border-stone-150 text-stone-600'
                                  }`}>
                                    {idx + 1}
                                  </span>
                                  <span className="font-black text-stone-850 text-[12px] font-sans">
                                    {item.displayName} {medalEmoji}
                                  </span>
                                </span>
                                <span className="font-mono font-extrabold text-indigo-700 bg-indigo-55 px-2 py-0.5 rounded border border-indigo-100/70 text-[11px]">
                                  평균: {item.engSpeedAvg}타
                                </span>
                              </div>

                              <div className="h-1.5 w-full bg-slate-100 border border-slate-150 rounded-full overflow-hidden font-sans">
                                <div 
                                  className={`h-full rounded-full transition-all duration-500 bg-indigo-600`} 
                                  style={{ width: `${Math.min(100, (item.engSpeedAvg / 250) * 100)}%` }}
                                />
                              </div>

                              <div className="flex justify-between text-[10px] text-stone-450 font-mono pl-6 font-sans">
                                <span className="font-sans font-bold">재적 인원: {item.total}명</span>
                                <span className="text-indigo-600 font-extrabold font-sans">영어 급수 취득 비율: {item.engRate}%</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                  </div>

                  {/* Stacked Full Width Layout (No more cramming into col-span-2 side-by-side, no horizontal scrolls!) */}
                  <div className="space-y-8 col-span-2">
                    
                    {/* 1. KOREAN SECTION (PLACED FIRST) - SEAMLESS ELEGANT PURPLE */}
                    <div className="border border-purple-100 rounded-2xl p-4 bg-purple-50/10 space-y-3">
                      <div className="flex items-center gap-2 border-b border-purple-100/50 pb-2">
                        <span className="w-2.5 h-2.5 bg-gradient-to-tr from-purple-600 to-indigo-500 rounded-full animate-pulse" />
                        <h5 className="text-xs font-black text-stone-850 tracking-wider flex items-center gap-1">
                          한글 타수 평균 현황판 <span className="text-[10px] text-purple-600 font-bold font-mono">(Korean Typing Speed)</span>
                        </h5>
                      </div>
                      
                      <div className="overflow-x-auto rounded-xl border border-purple-100/70 shadow-2xs">
                        <table className="w-full text-left text-xs text-stone-700 border-collapse table-auto">
                          <thead>
                            <tr className="bg-purple-50/70 text-purple-950 font-bold border-b border-purple-150 text-[11px]">
                              <th className="py-3 px-3 text-center border-r border-purple-150 font-black">학년/학과</th>
                              {integratedStats.months.map((m, idx) => (
                                <th key={idx} className="py-3 px-2 text-center font-black">{m}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-purple-100/70">
                            {/* 12 Departments */}
                            {integratedStats.korean.rows.map((row, rIdx) => (
                              <tr key={rIdx} className="hover:bg-purple-50/40 transition-colors">
                                <td className="py-2.5 px-3 bg-purple-50/20 text-stone-800 font-bold text-[11px] border-r border-purple-100 font-sans truncate text-center">
                                  {row.label}
                                </td>
                                {row.values.map((val, vIdx) => (
                                  <td key={vIdx} className="py-2.5 px-2 text-center font-mono text-[12px]">
                                    {val > 0 ? (
                                      <span className="font-bold text-purple-950">{val}타</span>
                                    ) : (
                                      <span className="text-stone-300">-</span>
                                    )}
                                  </td>
                                ))}
                              </tr>
                            ))}

                            {/* Spacer line */}
                            <tr className="bg-purple-100/30 font-bold">
                              <td colSpan={7} className="py-[1px] px-0 bg-purple-150"></td>
                            </tr>

                            {/* Grade Averages */}
                            {integratedStats.korean.gradeAverages.map((row, rIdx) => (
                              <tr key={rIdx} className="bg-purple-50/50 hover:bg-purple-100/30 transition-colors border-t border-purple-100 font-bold">
                                <td className="py-2.5 px-3 bg-purple-105/20 text-purple-800 font-black text-[11px] border-r border-purple-100 text-center font-sans">
                                  {row.label}
                                </td>
                                {row.values.map((val, vIdx) => (
                                  <td key={vIdx} className="py-2.5 px-2 text-center font-mono text-[12px] text-purple-900 font-extrabold">
                                    {val > 0 ? `${val}타` : '-'}
                                  </td>
                                ))}
                              </tr>
                            ))}

                            {/* Overall Average */}
                            <tr className="bg-gradient-to-r from-purple-700 to-indigo-750 font-black text-white text-[11.5px] border-t-2 border-purple-800">
                              <td className="py-3 px-3 bg-purple-850 text-white font-black text-[11px] border-r border-purple-800 text-center font-sans tracking-wide">
                                {integratedStats.korean.overallAverage.label}
                              </td>
                              {integratedStats.korean.overallAverage.values.map((val, vIdx) => (
                                <td key={vIdx} className="py-3 px-2 text-center font-mono text-[12px] text-white font-black">
                                  {val > 0 ? `${val}타` : '-'}
                                </td>
                              ))}
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* 2. ENGLISH SECTION (PLACED SECOND) - SEAMLESS ELEGANT INDIGO */}
                    <div className="border border-stone-200 rounded-2xl p-4 bg-stone-55/10 space-y-3">
                      <div className="flex items-center gap-2 border-b border-stone-200 pb-2">
                        <span className="w-2.5 h-2.5 bg-gradient-to-tr from-indigo-600 to-sky-500 rounded-full animate-pulse" />
                        <h5 className="text-xs font-black text-stone-850 tracking-wider flex items-center gap-1">
                          영어 타수 평균 현황판 <span className="text-[10px] text-indigo-600 font-bold font-mono">(English Typing Speed)</span>
                        </h5>
                      </div>
                      
                      <div className="overflow-x-auto rounded-xl border border-stone-200 shadow-2xs">
                        <table className="w-full text-left text-xs text-stone-700 border-collapse table-auto">
                          <thead>
                            <tr className="bg-stone-50 text-stone-600 font-bold border-b border-stone-200 text-[11px]">
                              <th className="py-3 px-3 text-center border-r border-stone-200 font-black">학년/학과</th>
                              {integratedStats.months.map((m, idx) => (
                                <th key={idx} className="py-3 px-2 text-center font-black">{m}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-150">
                            {/* 12 Departments */}
                            {integratedStats.english.rows.map((row, rIdx) => (
                              <tr key={rIdx} className="hover:bg-indigo-50/20 transition-colors">
                                <td className="py-2.5 px-3 bg-stone-50 text-stone-800 font-bold text-[11px] border-r border-stone-150 font-sans truncate text-center">
                                  {row.label}
                                </td>
                                {row.values.map((val, vIdx) => (
                                  <td key={vIdx} className="py-2.5 px-2 text-center font-mono text-[12px]">
                                    {val > 0 ? (
                                      <span className="font-bold text-indigo-950">{val}타</span>
                                    ) : (
                                      <span className="text-stone-300">-</span>
                                    )}
                                  </td>
                                ))}
                              </tr>
                            ))}

                            {/* Spacer line */}
                            <tr className="bg-stone-100/40">
                              <td colSpan={7} className="py-[1px] px-0 bg-stone-200"></td>
                            </tr>

                            {/* Grade Averages */}
                            {integratedStats.english.gradeAverages.map((row, rIdx) => (
                              <tr key={rIdx} className="bg-indigo-50/35 hover:bg-indigo-50/50 transition-colors border-t border-stone-200 font-bold">
                                <td className="py-2.5 px-3 bg-indigo-100/20 text-indigo-800 font-black text-[11px] border-r border-stone-150 text-center font-sans">
                                  {row.label}
                                </td>
                                {row.values.map((val, vIdx) => (
                                  <td key={vIdx} className="py-2.5 px-2 text-center font-mono text-[12px] text-indigo-900 font-extrabold">
                                    {val > 0 ? `${val}타` : '-'}
                                  </td>
                                ))}
                              </tr>
                            ))}

                            {/* Overall Average */}
                            <tr className="bg-gradient-to-r from-indigo-700 to-sky-700 font-black text-white text-[11.5px] border-t-2 border-indigo-700">
                              <td className="py-3 px-3 bg-indigo-850 text-white font-black text-[11px] border-r border-indigo-700 text-center font-sans tracking-wide">
                                {integratedStats.english.overallAverage.label}
                              </td>
                              {integratedStats.english.overallAverage.values.map((val, vIdx) => (
                                <td key={vIdx} className="py-3 px-2 text-center font-mono text-[12px] text-white font-black">
                                  {val > 0 ? `${val}타` : '-'}
                                </td>
                              ))}
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>

                  </div>
                </div>
              )}

        </div>
      )}

    </div>
  );
}
