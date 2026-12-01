import * as XLSX from 'xlsx';
import { TypingRecord } from '../types';
import { getMonthNumber } from '../data';

export interface ExcelStudentCertificate {
  studentId: string;
  name: string;
  department: string;
  grade: string;
  korSpeed: number;
  engSpeed: number;
  maxKorSpeed: number;
  maxEngSpeed: number;
  korPoints: number;
  engPoints: number;
  finalPoints: number;
  isCertified: boolean;
  levelAchievedMonth: string;
  isExcluded: boolean;
}

export interface ExcelExportPayload {
  students: ExcelStudentCertificate[];
  englishDb: TypingRecord[];
  koreanDb: TypingRecord[];
  sortedMonths: string[];
  integratedStats: {
    months: string[];
    korean: {
      rows: { grade: string; dept: string; label: string; values: number[] }[];
      gradeAverages: { label: string; values: number[] }[];
      overallAverage: { label: string; values: number[] };
    };
    english: {
      rows: { grade: string; dept: string; label: string; values: number[] }[];
      gradeAverages: { label: string; values: number[] }[];
      overallAverage: { label: string; values: number[] };
    };
  };
  aggregateStats: {
    totalCount: number;
    certifiedCount: number;
    certRate: number;
    avgKor: number;
    avgEng: number;
    level1Count: number;
    level2Count: number;
    level3Count: number;
    failCount: number;
    gradeStats: { grade: string; total: number; certified: number; rate: number; korSpeedAvg: number; engSpeedAvg: number }[];
    deptStats: { department: string; total: number; certified: number; rate: number; korSpeedAvg: number; engSpeedAvg: number }[];
    combinedStats: {
      grade: string;
      department: string;
      displayName: string;
      total: number;
      korRate: number;
      engRate: number;
      korSpeedAvg: number;
      engSpeedAvg: number;
    }[];
    bottleneck: {
      korCount: number;
      engCount: number;
      bothCount: number;
      korRate: number;
      engRate: number;
      bothRate: number;
      totalFails: number;
    };
  };
  allMonthsStats: {
    [month: string]: { num1: number; num2: number; num3: number; certifiedCount: number; totalCount: number };
  };
  monthlyDataHistory: {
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
    };
  };
  mvpLocks: { [month: string]: boolean };
  cumulativeFinalAwards: {
    korSpeed: { studentId: string; name: string; department: string; grade: string; value: number }[];
    engSpeed: { studentId: string; name: string; department: string; grade: string; value: number }[];
    korGrowth: { studentId: string; name: string; department: string; grade: string; value: number; initialMonth?: string; initialSpeed?: number; maxSpeed?: number }[];
    engGrowth: { studentId: string; name: string; department: string; grade: string; value: number; initialMonth?: string; initialSpeed?: number; maxSpeed?: number }[];
  };
  monthlyCertifiedUpgradeMap: {
    [month: string]: { studentId: string; name: string; grade: string; department: string; points: number; statusTag: string }[];
  };
  nameMismatchList: {
    studentId: string;
    grade: string;
    department: string;
    authName: string;
    engNames: string[];
    korNames: string[];
    mismatchReason: string;
  }[];
}

const cleanId = (id: string) => String(id || '').trim().replace(/[^0-9A-Za-z]/g, '');

const getLevelLabel = (pts: number): string => {
  if (pts === 3) return '1급';
  if (pts === 2) return '2급';
  if (pts === 1) return '3급';
  return '미달';
};

const getFinalTierLabel = (pts: number): string => {
  if (pts === 3) return '타자 1급';
  if (pts === 2) return '타자 2급';
  if (pts === 1) return '타자 3급';
  return '타자 꿈나무';
};

const calcDisplayWidth = (val: unknown): number => {
  if (val === null || val === undefined) return 0;
  const str = String(val);
  let width = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    // CJK / Hangul wide chars take ~2 columns
    if (code > 0xff) width += 2.1;
    else width += 1.1;
  }
  return Math.ceil(width);
};

const createAutoFitSheet = (rows: any[][]): XLSX.WorkSheet => {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const colWidths: number[] = [];

  rows.forEach(row => {
    row.forEach((cell, cIdx) => {
      const w = calcDisplayWidth(cell);
      if (!colWidths[cIdx] || w > colWidths[cIdx]) {
        colWidths[cIdx] = w;
      }
    });
  });

  ws['!cols'] = colWidths.map(w => ({ wch: Math.min(48, Math.max(8, w + 3)) }));
  return ws;
};

const formatDeptWithGwa = (dept: string): string => {
  if (!dept) return '';
  return dept.endsWith('과') ? dept : `${dept}과`;
};

const isSameDept = (d1: string, d2: string): boolean => {
  const norm = (s: string) => {
    if (!s) return '';
    if (s.includes('항공')) return '항공서비스';
    if (s.includes('부사관')) return '부사관경영';
    if (s.includes('SNS') || s.includes('sns')) return 'SNS마케팅';
    if (s.includes('콘텐츠') || s.includes('컨텐츠')) return '콘텐츠디자인';
    return s.trim();
  };
  return norm(d1) === norm(d2);
};

export function exportIntegratedAnalyticsWorkbook(payload: ExcelExportPayload): void {
  const wb = XLSX.utils.book_new();
  const months = payload.integratedStats.months; // ['5월', '6월', '7월', '8월', '9월', '10월']

  // =========================================================================
  // 1. 시트 1: 월별_학급평균_통합 (예: "1학년 항공서비스과 영어 타자 평균")
  // =========================================================================
  const sheet1Header = [
    '구분',
    '과목',
    '학년',
    '학과',
    '통계 항목명',
    ...months,
    '최고월 평균',
    '최초 대비 증감'
  ];
  const sheet1Rows: any[][] = [sheet1Header];

  const appendAverageRows = (
    subject: '한글' | '영어',
    grid: ExcelExportPayload['integratedStats']['korean']
  ) => {
    // 12개 학년×학과 행
    grid.rows.forEach(r => {
      const nonZeroVals = r.values.filter(v => v > 0);
      const maxAvg = nonZeroVals.length > 0 ? Math.max(...nonZeroVals) : null;
      const firstVal = nonZeroVals.length > 0 ? nonZeroVals[0] : null;
      const lastVal = nonZeroVals.length > 0 ? nonZeroVals[nonZeroVals.length - 1] : null;
      const diff = firstVal !== null && lastVal !== null && nonZeroVals.length >= 2 ? lastVal - firstVal : null;
      const deptLabel = formatDeptWithGwa(r.dept);

      sheet1Rows.push([
        '학급별',
        subject,
        `${r.grade}학년`,
        deptLabel,
        `${r.grade}학년 ${deptLabel} ${subject} 타자 평균`,
        ...r.values.map(v => (v > 0 ? v : null)),
        maxAvg,
        diff
      ]);
    });

    // 3개 학년 평균 행
    grid.gradeAverages.forEach((gRow, idx) => {
      const gradeNum = `${idx + 1}학년`;
      const nonZeroVals = gRow.values.filter(v => v > 0);
      const maxAvg = nonZeroVals.length > 0 ? Math.max(...nonZeroVals) : null;
      const firstVal = nonZeroVals.length > 0 ? nonZeroVals[0] : null;
      const lastVal = nonZeroVals.length > 0 ? nonZeroVals[nonZeroVals.length - 1] : null;
      const diff = firstVal !== null && lastVal !== null && nonZeroVals.length >= 2 ? lastVal - firstVal : null;

      sheet1Rows.push([
        '학년 평균',
        subject,
        gradeNum,
        '전체 학과',
        `${gradeNum} ${subject} 타자 평균`,
        ...gRow.values.map(v => (v > 0 ? v : null)),
        maxAvg,
        diff
      ]);
    });

    // 전교생 평균 행
    const oVals = grid.overallAverage.values;
    const oNonZero = oVals.filter(v => v > 0);
    const oMax = oNonZero.length > 0 ? Math.max(...oNonZero) : null;
    const oFirst = oNonZero.length > 0 ? oNonZero[0] : null;
    const oLast = oNonZero.length > 0 ? oNonZero[oNonZero.length - 1] : null;
    const oDiff = oFirst !== null && oLast !== null && oNonZero.length >= 2 ? oLast - oFirst : null;

    sheet1Rows.push([
      '전체 평균',
      subject,
      '전학년',
      '전체 학과',
      `전교생 ${subject} 타자 평균`,
      ...oVals.map(v => (v > 0 ? v : null)),
      oMax,
      oDiff
    ]);
  };

  appendAverageRows('영어', payload.integratedStats.english);
  appendAverageRows('한글', payload.integratedStats.korean);

  XLSX.utils.book_append_sheet(wb, createAutoFitSheet(sheet1Rows), '월별_학급평균_통합');

  // =========================================================================
  // 2. 시트 2: 반별_종합통계 (학급별 최고타수 평균 + 과목별/최종 급수 취득률)
  // =========================================================================
  const validStudents = payload.students.filter(s => !s.isExcluded);

  const sheet2Header = [
    '학년',
    '학과',
    '학급명',
    '재적 인원(명)',
    '한글 최고타수 평균',
    '한글 급수 취득인원(명)',
    '한글 급수 취득률(%)',
    '영어 최고타수 평균',
    '영어 급수 취득인원(명)',
    '영어 급수 취득률(%)',
    '최종 1급(명)',
    '최종 2급(명)',
    '최종 3급(명)',
    '타자 꿈나무(명)',
    '최종 자격 인증합계(명)',
    '최종 인증률(%)'
  ];
  const sheet2Rows: any[][] = [sheet2Header];

  payload.aggregateStats.combinedStats.forEach(c => {
    const classStudents = validStudents.filter(s => {
      const sGrade = String(s.grade || '').replace(/[^0-9]/g, '');
      return sGrade === c.grade && isSameDept(s.department, c.department);
    });
    const korCertCount = classStudents.filter(s => s.korPoints >= 1).length;
    const engCertCount = classStudents.filter(s => s.engPoints >= 1).length;
    const l1 = classStudents.filter(s => s.finalPoints === 3).length;
    const l2 = classStudents.filter(s => s.finalPoints === 2).length;
    const l3 = classStudents.filter(s => s.finalPoints === 1).length;
    const fail = classStudents.filter(s => s.finalPoints === 0).length;
    const certTotal = l1 + l2 + l3;
    const finalRate = c.total > 0 ? parseFloat(((certTotal / c.total) * 100).toFixed(1)) : 0;

    sheet2Rows.push([
      `${c.grade}학년`,
      formatDeptWithGwa(c.department),
      `${c.grade}학년 ${formatDeptWithGwa(c.department)}`,
      c.total,
      c.korSpeedAvg,
      korCertCount,
      c.korRate,
      c.engSpeedAvg,
      engCertCount,
      c.engRate,
      l1,
      l2,
      l3,
      fail,
      certTotal,
      finalRate
    ]);
  });

  XLSX.utils.book_append_sheet(wb, createAutoFitSheet(sheet2Rows), '반별_종합통계');

  // =========================================================================
  // 3. 시트 3: 전체통계_요약 (전교/학년/학과/월별 추이/미달 원인)
  // =========================================================================
  const sheet3Rows: any[][] = [
    ['[1] 전교 · 학년별 · 학과별 급수 및 타수 평균 요약'],
    ['구분', '대상', '재적 인원(명)', '최종 인증합계(명)', '최종 인증률(%)', '1급(명)', '2급(명)', '3급(명)', '꿈나무(명)', '한글 최고타수 평균', '영어 최고타수 평균']
  ];

  // 전교 합계
  sheet3Rows.push([
    '전교',
    '전체 학생',
    payload.aggregateStats.totalCount,
    payload.aggregateStats.certifiedCount,
    payload.aggregateStats.certRate,
    payload.aggregateStats.level1Count,
    payload.aggregateStats.level2Count,
    payload.aggregateStats.level3Count,
    payload.aggregateStats.failCount,
    payload.aggregateStats.avgKor,
    payload.aggregateStats.avgEng
  ]);

  // 학년별
  payload.aggregateStats.gradeStats.forEach(g => {
    const gList = validStudents.filter(s => String(s.grade || '').replace(/[^0-9]/g, '') === g.grade);
    sheet3Rows.push([
      '학년별',
      `${g.grade}학년`,
      g.total,
      g.certified,
      g.rate,
      gList.filter(s => s.finalPoints === 3).length,
      gList.filter(s => s.finalPoints === 2).length,
      gList.filter(s => s.finalPoints === 1).length,
      gList.filter(s => s.finalPoints === 0).length,
      g.korSpeedAvg,
      g.engSpeedAvg
    ]);
  });

  // 학과별
  payload.aggregateStats.deptStats.forEach(d => {
    const dList = validStudents.filter(s => isSameDept(s.department, d.department));
    sheet3Rows.push([
      '학과별',
      formatDeptWithGwa(d.department),
      d.total,
      d.certified,
      d.rate,
      dList.filter(s => s.finalPoints === 3).length,
      dList.filter(s => s.finalPoints === 2).length,
      dList.filter(s => s.finalPoints === 1).length,
      dList.filter(s => s.finalPoints === 0).length,
      d.korSpeedAvg,
      d.engSpeedAvg
    ]);
  });

  sheet3Rows.push([]);
  sheet3Rows.push(['[2] 월별 누적 급수 취득 및 평균 추이']);
  sheet3Rows.push(['월', 'MVP 마감여부', '한글 월평균', '영어 월평균', '재적 인원(명)', '누적 1급(명)', '누적 2급(명)', '누적 3급(명)', '누적 인증합계(명)', '누적 인증률(%)']);

  payload.sortedMonths.forEach(m => {
    const mIdx = months.indexOf(m);
    const korAvg = mIdx !== -1 ? (payload.integratedStats.korean.overallAverage.values[mIdx] || null) : null;
    const engAvg = mIdx !== -1 ? (payload.integratedStats.english.overallAverage.values[mIdx] || null) : null;
    const ms = payload.allMonthsStats[m] || { num1: 0, num2: 0, num3: 0, certifiedCount: 0, totalCount: 0 };
    const rate = ms.totalCount > 0 ? parseFloat(((ms.certifiedCount / ms.totalCount) * 100).toFixed(1)) : 0;

    sheet3Rows.push([
      m,
      payload.mvpLocks[m] ? '마감완료' : '진행중',
      korAvg,
      engAvg,
      ms.totalCount,
      ms.num1,
      ms.num2,
      ms.num3,
      ms.certifiedCount,
      rate
    ]);
  });

  sheet3Rows.push([]);
  sheet3Rows.push(['[3] 타자 꿈나무(미달) 원인 분석']);
  sheet3Rows.push(['유형', '학생 수(명)', '비율(%)', '설명']);
  sheet3Rows.push(['영어 타자만 미달', payload.aggregateStats.bottleneck.engCount, payload.aggregateStats.bottleneck.engRate, '한글 3급 이상(150타↑) 달성, 영어 100타 미만']);
  sheet3Rows.push(['한글 타자만 미달', payload.aggregateStats.bottleneck.korCount, payload.aggregateStats.bottleneck.korRate, '영어 3급 이상(100타↑) 달성, 한글 150타 미만']);
  sheet3Rows.push(['한글·영어 모두 미달', payload.aggregateStats.bottleneck.bothCount, payload.aggregateStats.bottleneck.bothRate, '한글 150타 미만 및 영어 100타 미만']);

  XLSX.utils.book_append_sheet(wb, createAutoFitSheet(sheet3Rows), '전체통계_요약');

  // =========================================================================
  // 4. 시트 4: 학생별_통합데이터 (전체 학번 오름차순 - 피벗/재가공용 마스터)
  // =========================================================================
  const sortedStudents = [...payload.students].sort((a, b) => {
    const numA = parseInt(cleanId(a.studentId), 10);
    const numB = parseInt(cleanId(b.studentId), 10);
    if (!isNaN(numA) && !isNaN(numB) && numA !== numB) return numA - numB;
    return a.studentId.localeCompare(b.studentId, undefined, { numeric: true });
  });

  const sheet4Header = [
    '학번',
    '이름',
    '학년',
    '학과',
    '통계제외(위탁/자퇴)',
    ...months.map(m => `한글_${m}`),
    '한글_응시횟수',
    '한글_최초타수',
    '한글_최고타수',
    '한글_향상도',
    '한글_급수',
    ...months.map(m => `영어_${m}`),
    '영어_응시횟수',
    '영어_최초타수',
    '영어_최고타수',
    '영어_향상도',
    '영어_급수',
    '인비챌린지_자격급수',
    '최종인증_획득월',
    '최초인증_취득월'
  ];
  const sheet4Rows: any[][] = [sheet4Header];

  sortedStudents.forEach(s => {
    const cid = cleanId(s.studentId);
    const sKor = payload.koreanDb
      .filter(r => cleanId(r.studentId) === cid && r.speed > 0)
      .sort((a, b) => getMonthNumber(a.month) - getMonthNumber(b.month));
    const sEng = payload.englishDb
      .filter(r => cleanId(r.studentId) === cid && r.speed > 0)
      .sort((a, b) => getMonthNumber(a.month) - getMonthNumber(b.month));

    const korByMonth = months.map(m => {
      const recs = sKor.filter(r => getMonthNumber(r.month) === getMonthNumber(m));
      return recs.length > 0 ? Math.max(...recs.map(r => r.speed)) : null;
    });
    const engByMonth = months.map(m => {
      const recs = sEng.filter(r => getMonthNumber(r.month) === getMonthNumber(m));
      return recs.length > 0 ? Math.max(...recs.map(r => r.speed)) : null;
    });

    const korInitial = sKor.length > 0 ? sKor[0].speed : null;
    const korMax = s.maxKorSpeed > 0 ? s.maxKorSpeed : null;
    const korGrowth = korInitial !== null && korMax !== null ? korMax - korInitial : null;

    const engInitial = sEng.length > 0 ? sEng[0].speed : null;
    const engMax = s.maxEngSpeed > 0 ? s.maxEngSpeed : null;
    const engGrowth = engInitial !== null && engMax !== null ? engMax - engInitial : null;

    // 최초 인증 취득월 (3급 이상 최초 달성월)
    let firstCertMonth = '-';
    if (!s.isExcluded) {
      for (const m of payload.sortedMonths) {
        const mNum = getMonthNumber(m);
        const kAtM = sKor.filter(r => getMonthNumber(r.month) <= mNum).reduce((max, r) => Math.max(max, r.speed), 0);
        const eAtM = sEng.filter(r => getMonthNumber(r.month) <= mNum).reduce((max, r) => Math.max(max, r.speed), 0);
        if (kAtM >= 150 && eAtM >= 100) {
          firstCertMonth = m;
          break;
        }
      }
    }

    sheet4Rows.push([
      s.studentId,
      s.name,
      `${s.grade}학년`,
      formatDeptWithGwa(s.department),
      s.isExcluded ? '제외' : '정상',
      ...korByMonth,
      sKor.length,
      korInitial,
      korMax,
      korGrowth,
      getLevelLabel(s.korPoints),
      ...engByMonth,
      sEng.length,
      engInitial,
      engMax,
      engGrowth,
      getLevelLabel(s.engPoints),
      s.isExcluded ? '제외' : getFinalTierLabel(s.finalPoints),
      s.levelAchievedMonth,
      firstCertMonth
    ]);
  });

  XLSX.utils.book_append_sheet(wb, createAutoFitSheet(sheet4Rows), '학생별_통합데이터');

  // =========================================================================
  // 5. 시트 5: 월별_급수취득_명단
  // =========================================================================
  const sheet5Rows: any[][] = [
    ['취득월', '구분', '최종인증월 여부', '학번', '이름', '학년', '학과', '취득 급수']
  ];

  const finalMonthMap = new Map<string, string>();
  validStudents.forEach(s => {
    if (s.finalPoints > 0 && s.levelAchievedMonth !== '-') {
      finalMonthMap.set(cleanId(s.studentId), s.levelAchievedMonth);
    }
  });

  payload.sortedMonths.forEach(m => {
    const list = payload.monthlyCertifiedUpgradeMap[m] || [];
    list.forEach(item => {
      const isFinalMonth = finalMonthMap.get(cleanId(item.studentId)) === m;
      sheet5Rows.push([
        m,
        item.statusTag.includes('승급') ? '승급' : '신규취득',
        isFinalMonth ? '최종급수달성월' : '',
        item.studentId,
        item.name,
        `${item.grade}학년`,
        formatDeptWithGwa(item.department),
        getLevelLabel(item.points)
      ]);
    });
  });

  XLSX.utils.book_append_sheet(wb, createAutoFitSheet(sheet5Rows), '월별_급수취득_명단');

  // =========================================================================
  // 6. 시트 6: 월간_MVP_및_명예의전당
  // =========================================================================
  const sheet6Rows: any[][] = [
    ['[1] 월간 MVP 수상자 명단'],
    ['월', '마감상태', '수상부문', '학년', '학번', '이름', '학과', '기록(타수/향상)', '비교월', '이전타수', '당월타수']
  ];

  payload.sortedMonths.forEach(m => {
    const winners = payload.monthlyDataHistory[m]?.winners || [];
    const lockLabel = payload.mvpLocks[m] ? '마감확정' : '실시간';
    winners.forEach(w => {
      sheet6Rows.push([
        m,
        lockLabel,
        w.reason,
        `${w.grade}학년`,
        w.studentId,
        w.name,
        formatDeptWithGwa(w.department),
        w.value,
        w.comparedMonth || '',
        w.prevSpeed ?? null,
        w.currentSpeed ?? null
      ]);
    });
  });

  sheet6Rows.push([]);
  sheet6Rows.push(['[2] 명예의 전당 (5월~10월 누적 최종 수상)']);
  sheet6Rows.push(['부문', '학년', '학번', '이름', '학과', '기록', '상세']);

  const appendHallRows = (
    category: string,
    list: { studentId: string; name: string; department: string; grade: string; value: number; initialMonth?: string; initialSpeed?: number; maxSpeed?: number }[],
    isGrowth: boolean
  ) => {
    list.forEach(item => {
      sheet6Rows.push([
        category,
        `${item.grade}학년`,
        item.studentId,
        item.name,
        formatDeptWithGwa(item.department),
        item.value,
        isGrowth && item.initialMonth
          ? `${item.initialMonth} 최초(${item.initialSpeed}타) → 최고(${item.maxSpeed}타)`
          : '최고 타수'
      ]);
    });
  };

  appendHallRows('한글 타자 최고 타수', payload.cumulativeFinalAwards.korSpeed, false);
  appendHallRows('영어 타자 최고 타수', payload.cumulativeFinalAwards.engSpeed, false);
  appendHallRows('한글 타자 최고 향상', payload.cumulativeFinalAwards.korGrowth, true);
  appendHallRows('영어 타자 최고 향상', payload.cumulativeFinalAwards.engGrowth, true);

  XLSX.utils.book_append_sheet(wb, createAutoFitSheet(sheet6Rows), '월간MVP_명예의전당');

  // =========================================================================
  // 7. 시트 7: 이름_불일치_점검
  // =========================================================================
  const sheet7Rows: any[][] = [
    ['학번', '학년', '학과', '학생명단(auth)', '영어시트(english_all)', '한글시트(korean_all)', '불일치 유형']
  ];

  if (payload.nameMismatchList.length === 0) {
    sheet7Rows.push(['-', '-', '-', '모든 시트 이름 일치 (불일치 0건)', '', '', '정상']);
  } else {
    payload.nameMismatchList.forEach(m => {
      sheet7Rows.push([
        m.studentId,
        `${m.grade}학년`,
        formatDeptWithGwa(m.department),
        m.authName || '미등록',
        m.engNames.join(', ') || '기록없음',
        m.korNames.join(', ') || '기록없음',
        m.mismatchReason
      ]);
    });
  }

  XLSX.utils.book_append_sheet(wb, createAutoFitSheet(sheet7Rows), '이름_불일치_점검');

  // Generate timestamped filename and download
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const filename = `2026_인비고_타자챌린지_통합통계_${yyyy}${mm}${dd}.xlsx`;

  XLSX.writeFile(wb, filename);
}
