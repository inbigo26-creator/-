import React, { useMemo, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Printer, CheckCircle2, Users, Layers } from 'lucide-react';

export interface ClassCertStudentItem {
  studentId: string;
  name: string;
  department: string;
  grade: string;
  maxKorSpeed: number;
  maxEngSpeed: number;
  korPoints: number;
  engPoints: number;
  finalPoints: number;
  isCertified: boolean;
  levelAchievedMonth: string;
  isExcluded: boolean;
}

interface ClassGroup {
  classKey: string;
  gradeNum: number;
  classNum: number;
  classLabel: string;
  department: string;
  totalEnrolled: number;
  certifiedStudents: ClassCertStudentItem[];
  level1Count: number;
  level2Count: number;
  level3Count: number;
}

const cleanStudentId = (id: string) => String(id || '').trim().replace(/[^0-9A-Za-z]/g, '');

const getLevelLabel = (points: number): string => {
  if (points === 3) return '1급';
  if (points === 2) return '2급';
  if (points === 1) return '3급';
  return '미달';
};

const parseStudentClassInfo = (
  studentId: string,
  fallbackGrade?: string
): { gradeNum: number; classNum: number; classKey: string; classLabel: string } | null => {
  const cleanId = cleanStudentId(studentId);
  if (!cleanId) return null;

  let gradeNum = NaN;
  let classNum = NaN;

  if (cleanId.length >= 5) {
    gradeNum = parseInt(cleanId.charAt(0), 10);
    classNum = parseInt(cleanId.slice(1, 3), 10);
  } else if (cleanId.length === 4) {
    gradeNum = parseInt(cleanId.charAt(0), 10);
    classNum = parseInt(cleanId.charAt(1), 10);
  } else if (fallbackGrade) {
    gradeNum = parseInt(String(fallbackGrade).replace(/[^0-9]/g, ''), 10);
  }

  if (isNaN(gradeNum) || isNaN(classNum) || classNum <= 0) return null;

  return {
    gradeNum,
    classNum,
    classKey: `${gradeNum}-${classNum}`,
    classLabel: `${gradeNum}학년 ${classNum}반`,
  };
};

const getPrintDateString = (): string => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
};

interface ClassRosterSheetProps {
  cls: ClassGroup;
  printDate: string;
  isPreview?: boolean;
}

const ClassRosterSheet: React.FC<ClassRosterSheetProps> = ({
  cls,
  printDate,
  isPreview = false,
}) => {
  const count = cls.certifiedStudents.length;
  const useTwoColumns = count > 35;
  const isCompact = count >= 25 && count <= 35;

  const cellPad = useTwoColumns
    ? 'py-[2px] px-1.5 text-[9.5px]'
    : isCompact
      ? 'py-[2.5px] px-2 text-[10px]'
      : 'py-[5px] px-2.5 text-[11px]';

  const headerPad = useTwoColumns
    ? 'py-1 px-1.5 text-[9px]'
    : isCompact
      ? 'py-1.5 px-2 text-[9.5px]'
      : 'py-2 px-2.5 text-[10px]';

  const renderTable = (rows: ClassCertStudentItem[], startIndex: number) => (
    <table className="w-full border-collapse border border-stone-400 text-stone-900">
      <thead>
        <tr className="bg-stone-100 text-stone-800 font-black border-b border-stone-400">
          <th className={`${headerPad} border-r border-stone-300 text-center w-9`}>순번</th>
          <th className={`${headerPad} border-r border-stone-300 text-center w-16`}>학번</th>
          <th className={`${headerPad} border-r border-stone-300 text-left`}>이름</th>
          {!useTwoColumns && (
            <>
              <th className={`${headerPad} border-r border-stone-300 text-center`}>한글 최고</th>
              <th className={`${headerPad} border-r border-stone-300 text-center`}>영어 최고</th>
              <th className={`${headerPad} border-r border-stone-300 text-center w-14`}>달성월</th>
            </>
          )}
          <th className={`${headerPad} border-r border-stone-300 text-center w-16`}>취득 급수</th>
          <th className={`${headerPad} text-center w-12`}>확인</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((s, idx) => {
          const seq = startIndex + idx + 1;
          const badgeStyle =
            s.finalPoints === 3
              ? 'bg-amber-50 text-amber-900 border-amber-300'
              : s.finalPoints === 2
                ? 'bg-slate-100 text-slate-800 border-slate-300'
                : 'bg-orange-50 text-orange-900 border-orange-300';

          return (
            <tr
              key={s.studentId}
              className={`border-b border-stone-300 ${idx % 2 === 1 ? 'bg-stone-50/50' : 'bg-white'}`}
            >
              <td className={`${cellPad} border-r border-stone-300 text-center font-mono text-stone-500`}>
                {seq}
              </td>
              <td className={`${cellPad} border-r border-stone-300 text-center font-mono font-bold text-stone-900`}>
                {s.studentId}
              </td>
              <td className={`${cellPad} border-r border-stone-300 font-bold text-stone-900 whitespace-nowrap`}>
                {s.name}
              </td>
              {!useTwoColumns && (
                <>
                  <td className={`${cellPad} border-r border-stone-300 text-center font-mono text-stone-700`}>
                    {s.maxKorSpeed}타 <span className="text-stone-500">({getLevelLabel(s.korPoints)})</span>
                  </td>
                  <td className={`${cellPad} border-r border-stone-300 text-center font-mono text-stone-700`}>
                    {s.maxEngSpeed}타 <span className="text-stone-500">({getLevelLabel(s.engPoints)})</span>
                  </td>
                  <td className={`${cellPad} border-r border-stone-300 text-center font-medium text-stone-700`}>
                    {s.levelAchievedMonth}
                  </td>
                </>
              )}
              <td className={`${cellPad} border-r border-stone-300 text-center`}>
                <span className={`inline-block px-1.5 py-[1px] rounded border font-black ${badgeStyle}`}>
                  {getLevelLabel(s.finalPoints)}
                </span>
              </td>
              <td className={`${cellPad} text-center`} />
            </tr>
          );
        })}
      </tbody>
    </table>
  );

  const half = Math.ceil(count / 2);

  return (
    <div className={isPreview ? 'bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4' : 'print-class-page'}>
      {/* Sheet Header */}
      <div className={`${isCompact || useTwoColumns ? 'pb-2 mb-2.5' : 'pb-3 mb-3.5'} border-b-2 border-stone-800 flex items-end justify-between gap-4`}>
        <div>
          <p className="text-[10px] font-bold text-indigo-700 tracking-wide">
            2026 Speed-Up 인비 타자 챌린지 · 자격 급수 인증 명단
          </p>
          <h3 className={`${isCompact || useTwoColumns ? 'text-lg' : 'text-xl'} font-black text-stone-900 tracking-tight mt-0.5`}>
            {cls.classLabel} 타자 급수 취득 명단{' '}
            <span className="text-sm font-bold text-stone-500">({cls.department}과)</span>
          </h3>
        </div>
        <div className="text-right shrink-0 space-y-1">
          <div className="text-[10px] text-stone-500 font-medium">출력일: {printDate}</div>
          <div className="flex items-center justify-end gap-1.5 text-[10.5px] font-black">
            <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800">
              취득 {count}명 / {cls.totalEnrolled}명
            </span>
            <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800">
              1급 {cls.level1Count}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700">
              2급 {cls.level2Count}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-orange-50 border border-orange-200 text-orange-800">
              3급 {cls.level3Count}
            </span>
          </div>
        </div>
      </div>

      {/* Table Body */}
      {count === 0 ? (
        <div className="py-12 text-center text-xs text-stone-400 font-semibold border border-dashed border-stone-200 rounded-xl">
          이 반에는 1급~3급 취득 학생이 없습니다.
        </div>
      ) : useTwoColumns ? (
        <div className="grid grid-cols-2 gap-3 items-start">
          <div>{renderTable(cls.certifiedStudents.slice(0, half), 0)}</div>
          <div>{renderTable(cls.certifiedStudents.slice(half), half)}</div>
        </div>
      ) : (
        renderTable(cls.certifiedStudents, 0)
      )}

      {/* Footer */}
      <div className={`${isPreview ? 'pt-2 border-t border-stone-200' : 'print-class-footer pt-1.5 border-t border-stone-300'} flex items-center justify-between text-[9.5px] text-stone-500 font-medium`}>
        <span>
          ※ 자격 기준: 한글·영어 모두 통과 (1급 350/200타, 2급 250/150타, 3급 150/100타 이상) · 1·2·3급 취득자만 포함
        </span>
        <span className="font-bold text-stone-700">{cls.classLabel} (1장)</span>
      </div>
    </div>
  );
};

export function ClassCertPrintSection({
  studentCertificates,
}: {
  studentCertificates: ClassCertStudentItem[];
}) {
  const [selectedClassKey, setSelectedClassKey] = useState<string>('all');
  const [printTargetKey, setPrintTargetKey] = useState<string>('all');

  const classGroups = useMemo<ClassGroup[]>(() => {
    const groupMap = new Map<
      string,
      {
        gradeNum: number;
        classNum: number;
        classLabel: string;
        deptCounts: Map<string, number>;
        totalEnrolled: number;
        certifiedStudents: ClassCertStudentItem[];
      }
    >();

    studentCertificates.forEach((s) => {
      if (s.isExcluded) return;
      const info = parseStudentClassInfo(s.studentId, s.grade);
      if (!info) return;

      let group = groupMap.get(info.classKey);
      if (!group) {
        group = {
          gradeNum: info.gradeNum,
          classNum: info.classNum,
          classLabel: info.classLabel,
          deptCounts: new Map(),
          totalEnrolled: 0,
          certifiedStudents: [],
        };
        groupMap.set(info.classKey, group);
      }

      group.totalEnrolled += 1;
      if (s.department) {
        group.deptCounts.set(s.department, (group.deptCounts.get(s.department) || 0) + 1);
      }

      if (s.isCertified && s.finalPoints > 0) {
        group.certifiedStudents.push(s);
      }
    });

    const result: ClassGroup[] = [];
    groupMap.forEach((g, classKey) => {
      const sortedStudents = [...g.certifiedStudents].sort((a, b) => {
        const numA = parseInt(cleanStudentId(a.studentId), 10);
        const numB = parseInt(cleanStudentId(b.studentId), 10);
        if (!isNaN(numA) && !isNaN(numB) && numA !== numB) return numA - numB;
        return a.studentId.localeCompare(b.studentId, undefined, { numeric: true });
      });

      let topDept = '공통';
      let topCount = -1;
      g.deptCounts.forEach((cnt, dept) => {
        if (cnt > topCount) {
          topCount = cnt;
          topDept = dept;
        }
      });

      result.push({
        classKey,
        gradeNum: g.gradeNum,
        classNum: g.classNum,
        classLabel: g.classLabel,
        department: topDept,
        totalEnrolled: g.totalEnrolled,
        certifiedStudents: sortedStudents,
        level1Count: sortedStudents.filter((s) => s.finalPoints === 3).length,
        level2Count: sortedStudents.filter((s) => s.finalPoints === 2).length,
        level3Count: sortedStudents.filter((s) => s.finalPoints === 1).length,
      });
    });

    return result.sort((a, b) => a.gradeNum - b.gradeNum || a.classNum - b.classNum);
  }, [studentCertificates]);

  const printableClasses = useMemo(
    () => classGroups.filter((c) => c.certifiedStudents.length > 0),
    [classGroups]
  );

  const gradeBuckets = useMemo(() => {
    const map = new Map<number, ClassGroup[]>();
    classGroups.forEach((c) => {
      const arr = map.get(c.gradeNum) || [];
      arr.push(c);
      map.set(c.gradeNum, arr);
    });
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [classGroups]);

  const selectedClassGroup = useMemo(
    () => classGroups.find((c) => c.classKey === selectedClassKey) || null,
    [classGroups, selectedClassKey]
  );

  const classesToPrint = useMemo(() => {
    if (printTargetKey === 'all') {
      return printableClasses;
    }
    const target = classGroups.find((c) => c.classKey === printTargetKey);
    return target && target.certifiedStudents.length > 0 ? [target] : [];
  }, [printTargetKey, printableClasses, classGroups]);

  const triggerPrint = (targetKey: string) => {
    flushSync(() => {
      setPrintTargetKey(targetKey);
    });
    requestAnimationFrame(() => {
      setTimeout(() => {
        window.print();
      }, 40);
    });
  };

  const printDate = getPrintDateString();

  return (
    <>
      <div
        id="class-cert-print-section"
        className="bg-white rounded-2xl border border-indigo-200/80 p-6 space-y-5 shadow-2xs"
      >
        {/* Header & Print Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-stone-100">
          <div className="space-y-1">
            <h4 className="text-[13px] font-black text-stone-900 tracking-wider uppercase flex items-center gap-1.5 font-sans">
              <Printer className="h-4 w-4 text-indigo-600" />
              반별 타자 급수 취득 명단 출력 (1급·2급·3급)
            </h4>
            <p className="text-[11px] text-stone-500 font-sans">
              학년-반을 선택해 1장만 인쇄하거나 전체 반을 한 번에 인쇄할 수 있습니다.{' '}
              <strong className="text-indigo-700">출력 시 무조건 한 반당 A4 1장씩</strong> 분리 인쇄됩니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {selectedClassKey !== 'all' && selectedClassGroup && (
              <button
                type="button"
                disabled={selectedClassGroup.certifiedStudents.length === 0}
                onClick={() => triggerPrint(selectedClassKey)}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-black transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{selectedClassGroup.classLabel} 인쇄 (1장)</span>
              </button>
            )}

            <button
              type="button"
              disabled={printableClasses.length === 0}
              onClick={() => triggerPrint('all')}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-40 text-white text-xs font-black transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>전체 반 모두 인쇄 ({printableClasses.length}장 · 반당 1장)</span>
            </button>
          </div>
        </div>

        {/* Selector Controls: Dropdown + Quick Class Pills */}
        {classGroups.length === 0 ? (
          <div className="py-10 text-center text-xs text-stone-400 font-semibold bg-stone-50/50 rounded-xl border border-dashed border-stone-200">
            학번 기반 반 정보를 불러올 수 있는 학생 데이터가 없습니다.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 bg-stone-50 rounded-xl border border-stone-200/80 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-black text-stone-700 flex items-center gap-1">
                    <Users className="h-3.5 w-3.5 text-indigo-600" />
                    학년-반 선택:
                  </span>
                  <select
                    value={selectedClassKey}
                    onChange={(e) => setSelectedClassKey(e.target.value)}
                    className="bg-white border border-stone-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-stone-800 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="all">
                      전체 학년-반 모두 보기 ({printableClasses.length}개 반 · 각 1장)
                    </option>
                    {gradeBuckets.map(([gradeNum, list]) => (
                      <optgroup key={gradeNum} label={`${gradeNum}학년`}>
                        {list.map((c) => (
                          <option key={c.classKey} value={c.classKey}>
                            {c.classLabel} ({c.department}과 · 취득 {c.certifiedStudents.length}명)
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-stone-500">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>타자 꿈나무(미달) 및 (위탁)·(자퇴) 제외, 1·2·3급만 출력</span>
                </div>
              </div>

              {/* Quick Grade-Class Pill Grid */}
              <div className="space-y-2 pt-2 border-t border-stone-200/70">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedClassKey('all')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-all cursor-pointer border ${
                      selectedClassKey === 'all'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                        : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    전체 반 ({printableClasses.length}반)
                  </button>
                </div>

                <div className="space-y-1.5">
                  {gradeBuckets.map(([gradeNum, list]) => (
                    <div key={gradeNum} className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10.5px] font-black text-stone-500 w-11 shrink-0">
                        {gradeNum}학년
                      </span>
                      {list.map((c) => {
                        const isSelected = selectedClassKey === c.classKey;
                        const isEmpty = c.certifiedStudents.length === 0;
                        return (
                          <button
                            key={c.classKey}
                            type="button"
                            onClick={() => setSelectedClassKey(c.classKey)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border flex items-center gap-1 ${
                              isSelected
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                : isEmpty
                                  ? 'bg-stone-100 text-stone-400 border-stone-200 hover:bg-stone-200/60'
                                  : 'bg-white text-stone-700 border-stone-200 hover:border-indigo-300 hover:bg-indigo-50/40'
                            }`}
                          >
                            <span>{c.classNum}반</span>
                            <span
                              className={`text-[9.5px] font-mono px-1 rounded ${
                                isSelected
                                  ? 'bg-white/20 text-white'
                                  : isEmpty
                                    ? 'text-stone-400'
                                    : 'bg-indigo-50 text-indigo-700'
                              }`}
                            >
                              {c.certifiedStudents.length}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Live Screen Preview */}
            {selectedClassKey === 'all' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="font-bold text-stone-600">
                    전체 반 인쇄 미리보기 — 총{' '}
                    <strong className="text-indigo-700 font-mono">{printableClasses.length}개 반</strong> (인쇄 시{' '}
                    <strong className="text-indigo-700 font-mono">{printableClasses.length}장</strong>, 반당 1장)
                  </span>
                  <span className="text-[10.5px] text-stone-400 font-medium">
                    각 반 학번 오름차순 정렬
                  </span>
                </div>

                {printableClasses.length === 0 ? (
                  <div className="py-10 text-center text-xs text-stone-400 font-semibold bg-stone-50/50 rounded-xl border border-dashed border-stone-200">
                    급수(1·2·3급) 취득 학생이 있는 반이 없습니다.
                  </div>
                ) : (
                  <div className="max-h-[540px] overflow-y-auto space-y-5 pr-1 bg-stone-100/70 p-4 rounded-2xl border border-stone-200/80">
                    {printableClasses.map((cls) => (
                      <ClassRosterSheet key={cls.classKey} cls={cls} printDate={printDate} isPreview />
                    ))}
                  </div>
                )}
              </div>
            ) : selectedClassGroup ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="font-bold text-stone-600">
                    <strong className="text-indigo-700">{selectedClassGroup.classLabel}</strong> 인쇄 미리보기 (1장)
                  </span>
                  <span className="text-[10.5px] text-stone-400 font-medium">
                    학번 오름차순 정렬
                  </span>
                </div>
                <div className="bg-stone-100/70 p-4 rounded-2xl border border-stone-200/80">
                  <ClassRosterSheet cls={selectedClassGroup} printDate={printDate} isPreview />
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Dedicated Portal Print Root (Direct child of body so 1-class-per-page pagination never breaks inside flex/overflow containers) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div id="class-cert-print-root">
            {classesToPrint.map((cls) => (
              <ClassRosterSheet key={cls.classKey} cls={cls} printDate={printDate} />
            ))}
          </div>,
          document.body
        )}
    </>
  );
}
