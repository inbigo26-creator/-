import React, { useMemo, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Printer, CheckCircle2, Users, Layers, Gift } from 'lucide-react';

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
  gift3Count: number; // 1급 + 2급 + 3급
  gift2Count: number; // 1급 + 2급
  gift1Count: number; // 1급
}

interface ClassPairGroup {
  pairKey: string;
  gradeNum: number;
  pairLabel: string;
  shortPairLabel: string;
  departmentLabel: string;
  classes: ClassGroup[];
  totalCertified: number;
  gift3Total: number;
  gift2Total: number;
  gift1Total: number;
}

type PrintLayoutMode = 'paired' | 'single';

const cleanStudentId = (id: string) => String(id || '').trim().replace(/[^0-9A-Za-z]/g, '');

const getLevelLabel = (points: number): string => {
  if (points === 3) return '1급';
  if (points === 2) return '2급';
  if (points === 1) return '3급';
  return '미달';
};

const formatDeptWithGwa = (dept: string): string => {
  const trimmed = String(dept || '').trim();
  if (!trimmed) return '공통';
  return trimmed.endsWith('과') ? trimmed : `${trimmed}과`;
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

const GiftCheckCell: React.FC<{ eligible: boolean; compact?: boolean }> = ({ eligible, compact }) => (
  <div className="flex items-center justify-center">
    {eligible ? (
      <span
        className={`inline-block border-[1.5px] border-stone-800 rounded-[2px] bg-white ${
          compact ? 'w-3 h-3' : 'w-3.5 h-3.5'
        }`}
      />
    ) : (
      <span className="text-stone-300 font-normal select-none">-</span>
    )}
  </div>
);

interface SingleClassSheetProps {
  cls: ClassGroup;
  printDate: string;
  isPreview?: boolean;
}

const SingleClassRosterSheet: React.FC<SingleClassSheetProps> = ({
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
      : 'py-[4.5px] px-2.5 text-[11px]';

  const headerPad = useTwoColumns
    ? 'py-1 px-1.5 text-[9px]'
    : isCompact
      ? 'py-1 px-2 text-[9.5px]'
      : 'py-1.5 px-2.5 text-[10px]';

  const renderTable = (rows: ClassCertStudentItem[], startIndex: number) => (
    <table className="w-full table-fixed border-collapse border border-stone-500 text-stone-900">
      <thead>
        <tr className="bg-stone-100 text-stone-800 font-black border-b border-stone-400">
          <th rowSpan={2} className={`${headerPad} border-r border-stone-300 text-center w-9`}>
            순번
          </th>
          <th rowSpan={2} className={`${headerPad} border-r border-stone-300 text-center w-16`}>
            학번
          </th>
          <th rowSpan={2} className={`${headerPad} border-r border-stone-300 text-left`}>
            이름
          </th>
          {!useTwoColumns && (
            <>
              <th rowSpan={2} className={`${headerPad} border-r border-stone-300 text-center w-24`}>
                한글 최고
              </th>
              <th rowSpan={2} className={`${headerPad} border-r border-stone-300 text-center w-24`}>
                영어 최고
              </th>
            </>
          )}
          <th rowSpan={2} className={`${headerPad} border-r border-stone-400 text-center w-16`}>
            취득급수
          </th>
          <th
            colSpan={3}
            className="py-1 px-1.5 text-[9.5px] text-center bg-indigo-50/70 text-indigo-950 border-b border-stone-300 w-[144px]"
          >
            선물 수령 체크
          </th>
        </tr>
        <tr className="bg-indigo-50/40 text-stone-700 font-black border-b border-stone-500 text-[9.5px]">
          <th className="py-1 px-1 border-r border-stone-300 text-center w-12">3급선물</th>
          <th className="py-1 px-1 border-r border-stone-300 text-center w-12">2급선물</th>
          <th className="py-1 px-1 text-center w-12">1급선물</th>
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
              <td className={`${cellPad} border-r border-stone-300 font-bold text-stone-900 break-words`}>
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
                </>
              )}
              <td className={`${cellPad} border-r border-stone-400 text-center`}>
                <span className={`inline-block px-1.5 py-[1px] rounded border font-black ${badgeStyle}`}>
                  {getLevelLabel(s.finalPoints)}
                </span>
              </td>
              <td className={`${cellPad} border-r border-stone-300 text-center`}>
                <GiftCheckCell eligible={s.finalPoints >= 1} compact={useTwoColumns || isCompact} />
              </td>
              <td className={`${cellPad} border-r border-stone-300 text-center`}>
                <GiftCheckCell eligible={s.finalPoints >= 2} compact={useTwoColumns || isCompact} />
              </td>
              <td className={`${cellPad} text-center`}>
                <GiftCheckCell eligible={s.finalPoints >= 3} compact={useTwoColumns || isCompact} />
              </td>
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
            2026 Speed-Up 인비 타자 챌린지 · 급수별 선물 수령 체크 명단
          </p>
          <h3 className="text-xl font-black text-stone-950 tracking-tight mt-0.5 flex flex-wrap items-baseline gap-3">
            <span>
              {cls.gradeNum}학년 {formatDeptWithGwa(cls.department)} ({cls.classNum}반)
            </span>
            <span className="text-[18px] font-extrabold text-stone-850 tracking-normal inline-flex items-baseline">
              (<span className="inline-block w-28" />) 선생님
            </span>
          </h3>
        </div>
        <div className="text-right shrink-0 space-y-1">
          <div className="text-[10px] text-stone-500 font-medium">
            출력일: {printDate} · 취득 {count}명 / {cls.totalEnrolled}명
          </div>
          <div className="flex items-center justify-end gap-1.5 text-[10.5px] font-black">
            <span className="px-2 py-0.5 rounded bg-orange-50 border border-orange-200 text-orange-800">
              3급 선물: {cls.gift3Count}개
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-800">
              2급 선물: {cls.gift2Count}개
            </span>
            <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-900">
              1급 선물: {cls.gift1Count}개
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
          ※ 선물 지급 기준: 1급(1·2·3급 선물 모두) / 2급(2·3급 선물) / 3급(3급 선물) · 타자 꿈나무 및 제외자 미포함
        </span>
        <span className="font-bold text-stone-700">{cls.classLabel} (1장)</span>
      </div>
    </div>
  );
};

interface PairedClassSheetProps {
  pair: ClassPairGroup;
  printDate: string;
  isPreview?: boolean;
}

const PairedClassRosterSheet: React.FC<PairedClassSheetProps> = ({
  pair,
  printDate,
  isPreview = false,
}) => {
  const renderHalfClassBlock = (cls: ClassGroup, position: 'top' | 'bottom', hasBottom: boolean) => {
    const count = cls.certifiedStudents.length;
    const useTwoColInsideHalf = count > 22;
    const isUltraCompact = count >= 17 && count <= 22;
    const isCompact = count >= 13 && count < 17;

    const cellPad = useTwoColInsideHalf
      ? 'py-[1.5px] px-1.5 text-[9px] leading-tight'
      : isUltraCompact
        ? 'py-[2px] px-2 text-[9.5px] leading-tight'
        : isCompact
          ? 'py-[3px] px-2 text-[10px] leading-tight'
          : 'py-[4.5px] px-2.5 text-[11px] leading-tight';

    const headerPad = useTwoColInsideHalf || isUltraCompact
      ? 'py-[2px] px-1.5 text-[9px]'
      : 'py-1 px-2 text-[9.5px]';

    const renderTable = (rows: ClassCertStudentItem[], startIdx: number) => (
      <table className="w-full table-fixed border-collapse border border-stone-500 text-stone-900">
        <thead>
          <tr className="bg-stone-100 text-stone-800 font-black border-b border-stone-400">
            <th rowSpan={2} className={`${headerPad} border-r border-stone-300 text-center ${useTwoColInsideHalf ? 'w-7' : 'w-10'}`}>
              순번
            </th>
            <th rowSpan={2} className={`${headerPad} border-r border-stone-300 text-center ${useTwoColInsideHalf ? 'w-14' : 'w-20'}`}>
              학번
            </th>
            <th rowSpan={2} className={`${headerPad} border-r border-stone-300 text-left`}>
              이름
            </th>
            <th rowSpan={2} className={`${headerPad} border-r border-stone-400 text-center ${useTwoColInsideHalf ? 'w-12' : 'w-16'}`}>
              취득급수
            </th>
            <th
              colSpan={3}
              className={`py-[2px] px-1 text-[9px] text-center bg-indigo-50/80 text-indigo-950 border-b border-stone-300 ${
                useTwoColInsideHalf ? 'w-[96px]' : 'w-[168px]'
              }`}
            >
              선물 수령 체크
            </th>
          </tr>
          <tr className="bg-indigo-50/40 text-stone-700 font-black border-b border-stone-500 text-[9px]">
            <th className="py-[2px] px-1 border-r border-stone-300 text-center">3급선물</th>
            <th className="py-[2px] px-1 border-r border-stone-300 text-center">2급선물</th>
            <th className="py-[2px] px-1 text-center">1급선물</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s, idx) => {
            const seq = startIdx + idx + 1;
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
                <td className={`${cellPad} border-r border-stone-300 font-bold text-stone-900 break-words`}>
                  {s.name}
                </td>
                <td className={`${cellPad} border-r border-stone-400 text-center`}>
                  <span className={`inline-block px-1.5 py-[0.5px] rounded border font-black text-[9.5px] ${badgeStyle}`}>
                    {getLevelLabel(s.finalPoints)}
                  </span>
                </td>
                <td className={`${cellPad} border-r border-stone-300 text-center`}>
                  <GiftCheckCell eligible={s.finalPoints >= 1} compact={isUltraCompact || useTwoColInsideHalf} />
                </td>
                <td className={`${cellPad} border-r border-stone-300 text-center`}>
                  <GiftCheckCell eligible={s.finalPoints >= 2} compact={isUltraCompact || useTwoColInsideHalf} />
                </td>
                <td className={`${cellPad} text-center`}>
                  <GiftCheckCell eligible={s.finalPoints >= 3} compact={isUltraCompact || useTwoColInsideHalf} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );

    const half = Math.ceil(count / 2);

    return (
      <div
        key={cls.classKey}
        className={`${
          isPreview
            ? `min-h-[240px] ${position === 'top' && hasBottom ? 'pb-4 mb-4 border-b border-dashed border-stone-300' : ''}`
            : `print-half-block ${position === 'top' && hasBottom ? 'pb-2 mb-2 border-b border-dashed border-stone-400' : ''}`
        }`}
      >
        {/* Class Sub-header */}
        <div className="mb-1.5 pb-1 border-b border-stone-800 flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="text-[14px] font-black text-stone-950">{cls.classLabel}</span>
            <span className="text-[10.5px] font-bold text-stone-500">
              취득 {count}명 / 재적 {cls.totalEnrolled}명 (1급 {cls.level1Count} · 2급 {cls.level2Count} · 3급 {cls.level3Count})
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] font-black shrink-0">
            <span className="px-2 py-[1px] rounded bg-orange-50 border border-orange-200 text-orange-800">
              3급 선물: {cls.gift3Count}개
            </span>
            <span className="px-2 py-[1px] rounded bg-slate-100 border border-slate-300 text-slate-800">
              2급 선물: {cls.gift2Count}개
            </span>
            <span className="px-2 py-[1px] rounded bg-amber-50 border border-amber-300 text-amber-900">
              1급 선물: {cls.gift1Count}개
            </span>
          </div>
        </div>

        {count === 0 ? (
          <div className="py-10 text-center text-xs text-stone-400 font-semibold border border-dashed border-stone-300 rounded-lg">
            1급~3급 취득 학생이 없습니다.
          </div>
        ) : useTwoColInsideHalf ? (
          <div className="grid grid-cols-2 gap-2.5 items-start">
            <div>{renderTable(cls.certifiedStudents.slice(0, half), 0)}</div>
            <div>{renderTable(cls.certifiedStudents.slice(half), half)}</div>
          </div>
        ) : (
          renderTable(cls.certifiedStudents, 0)
        )}
      </div>
    );
  };

  const topClass = pair.classes[0];
  const bottomClass = pair.classes[1];

  return (
    <div className={isPreview ? 'bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-3' : 'print-class-page'}>
      {/* Big Department + Teacher Handwriting Blank Header */}
      <div className="pb-2 mb-2.5 border-b-2 border-stone-900 flex items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold text-indigo-700 tracking-wide">
            2026 Speed-Up 인비 타자 챌린지 · 급수별 선물 수령 체크 명단 ({pair.shortPairLabel})
          </p>
          <h3 className="text-[22px] font-black text-stone-950 tracking-tight leading-tight mt-0.5 flex flex-wrap items-baseline gap-3.5">
            <span>
              {pair.gradeNum}학년 {pair.departmentLabel}
            </span>
            <span className="text-[19px] font-extrabold text-stone-850 tracking-normal inline-flex items-baseline">
              (<span className="inline-block w-32" />) 선생님
            </span>
          </h3>
        </div>
        <div className="text-right shrink-0 space-y-1">
          <div className="text-[10px] text-stone-500 font-medium">
            출력일: {printDate} · 총 취득 {pair.totalCertified}명
          </div>
          <div className="flex items-center justify-end gap-1.5 text-[10px] font-black">
            <span className="px-1.5 py-[1px] rounded bg-orange-50 border border-orange-200 text-orange-800">
              3급선물 합계 {pair.gift3Total}개
            </span>
            <span className="px-1.5 py-[1px] rounded bg-slate-100 border border-slate-300 text-slate-800">
              2급선물 합계 {pair.gift2Total}개
            </span>
            <span className="px-1.5 py-[1px] rounded bg-amber-50 border border-amber-300 text-amber-900">
              1급선물 합계 {pair.gift1Total}개
            </span>
          </div>
        </div>
      </div>

      {/* Top Half (앞반) & Bottom Half (뒷반) */}
      <div>
        {topClass && renderHalfClassBlock(topClass, 'top', Boolean(bottomClass))}
        {bottomClass && renderHalfClassBlock(bottomClass, 'bottom', true)}
      </div>

      {/* Footer */}
      <div className={`${isPreview ? 'pt-2 border-t border-stone-200' : 'print-class-footer pt-1.5 border-t border-stone-300'} flex items-center justify-between text-[9px] text-stone-500 font-medium`}>
        <span>
          ※ 1급 취득자는 1·2·3급 선물 모두 지급 / 2급은 2·3급 선물 / 3급은 3급 선물 지급 (체크란 모두 확인)
        </span>
        <span className="font-bold text-stone-700">
          {pair.gradeNum}학년 {pair.departmentLabel} · {pair.shortPairLabel} (1장)
        </span>
      </div>
    </div>
  );
};

export function ClassCertPrintSection({
  studentCertificates,
}: {
  studentCertificates: ClassCertStudentItem[];
}) {
  const [layoutMode, setLayoutMode] = useState<PrintLayoutMode>('paired');
  const [selectedKey, setSelectedKey] = useState<string>('all');
  const [printRequest, setPrintRequest] = useState<{ mode: PrintLayoutMode; targetKey: string }>({
    mode: 'paired',
    targetKey: 'all',
  });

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

      const level1Count = sortedStudents.filter((s) => s.finalPoints === 3).length;
      const level2Count = sortedStudents.filter((s) => s.finalPoints === 2).length;
      const level3Count = sortedStudents.filter((s) => s.finalPoints === 1).length;

      result.push({
        classKey,
        gradeNum: g.gradeNum,
        classNum: g.classNum,
        classLabel: g.classLabel,
        department: topDept,
        totalEnrolled: g.totalEnrolled,
        certifiedStudents: sortedStudents,
        level1Count,
        level2Count,
        level3Count,
        gift3Count: level1Count + level2Count + level3Count,
        gift2Count: level1Count + level2Count,
        gift1Count: level1Count,
      });
    });

    return result.sort((a, b) => a.gradeNum - b.gradeNum || a.classNum - b.classNum);
  }, [studentCertificates]);

  // Group into 2-class pairs within each grade (1·2반, 3·4반, 5·6반, 7·8반...)
  const classPairs = useMemo<ClassPairGroup[]>(() => {
    const byGrade = new Map<number, ClassGroup[]>();
    classGroups.forEach((c) => {
      const arr = byGrade.get(c.gradeNum) || [];
      arr.push(c);
      byGrade.set(c.gradeNum, arr);
    });

    const pairs: ClassPairGroup[] = [];
    Array.from(byGrade.keys())
      .sort((a, b) => a - b)
      .forEach((gradeNum) => {
        const list = byGrade.get(gradeNum) || [];
        for (let i = 0; i < list.length; i += 2) {
          const chunk = list.slice(i, i + 2);
          const totalCertified = chunk.reduce((sum, c) => sum + c.certifiedStudents.length, 0);
          if (totalCertified === 0) continue;

          const pairKey = chunk.map((c) => c.classKey).join('+');
          const shortPairLabel =
            chunk.length === 2 ? `${chunk[0].classNum}·${chunk[1].classNum}반` : `${chunk[0].classNum}반`;
          const pairLabel = `${gradeNum}학년 ${shortPairLabel}`;

          const depts = Array.from(new Set(chunk.map((c) => c.department).filter(Boolean)));
          const departmentLabel = depts.map((d) => formatDeptWithGwa(d)).join(' · ');

          pairs.push({
            pairKey,
            gradeNum,
            pairLabel,
            shortPairLabel,
            departmentLabel,
            classes: chunk,
            totalCertified,
            gift3Total: chunk.reduce((sum, c) => sum + c.gift3Count, 0),
            gift2Total: chunk.reduce((sum, c) => sum + c.gift2Count, 0),
            gift1Total: chunk.reduce((sum, c) => sum + c.gift1Count, 0),
          });
        }
      });

    return pairs;
  }, [classGroups]);

  const printableSingleClasses = useMemo(
    () => classGroups.filter((c) => c.certifiedStudents.length > 0),
    [classGroups]
  );

  const gradeBucketsSingle = useMemo(() => {
    const map = new Map<number, ClassGroup[]>();
    classGroups.forEach((c) => {
      const arr = map.get(c.gradeNum) || [];
      arr.push(c);
      map.set(c.gradeNum, arr);
    });
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [classGroups]);

  const gradeBucketsPaired = useMemo(() => {
    const map = new Map<number, ClassPairGroup[]>();
    classPairs.forEach((p) => {
      const arr = map.get(p.gradeNum) || [];
      arr.push(p);
      map.set(p.gradeNum, arr);
    });
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [classPairs]);

  const handleModeChange = (mode: PrintLayoutMode) => {
    setLayoutMode(mode);
    setSelectedKey('all');
  };

  const selectedSingleGroup = useMemo(
    () => (layoutMode === 'single' ? classGroups.find((c) => c.classKey === selectedKey) || null : null),
    [layoutMode, classGroups, selectedKey]
  );

  const selectedPairGroup = useMemo(
    () => (layoutMode === 'paired' ? classPairs.find((p) => p.pairKey === selectedKey) || null : null),
    [layoutMode, classPairs, selectedKey]
  );

  const sheetsToPrint = useMemo(() => {
    if (printRequest.mode === 'paired') {
      if (printRequest.targetKey === 'all') return { mode: 'paired' as const, items: classPairs };
      const target = classPairs.find((p) => p.pairKey === printRequest.targetKey);
      return { mode: 'paired' as const, items: target ? [target] : [] };
    }
    if (printRequest.targetKey === 'all') {
      return { mode: 'single' as const, items: printableSingleClasses };
    }
    const target = classGroups.find((c) => c.classKey === printRequest.targetKey);
    return {
      mode: 'single' as const,
      items: target && target.certifiedStudents.length > 0 ? [target] : [],
    };
  }, [printRequest, classPairs, printableSingleClasses, classGroups]);

  const triggerPrint = (mode: PrintLayoutMode, targetKey: string) => {
    flushSync(() => {
      setPrintRequest({ mode, targetKey });
    });
    requestAnimationFrame(() => {
      setTimeout(() => {
        window.print();
      }, 40);
    });
  };

  const printDate = getPrintDateString();
  const totalPrintableSheets =
    layoutMode === 'paired' ? classPairs.length : printableSingleClasses.length;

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
              반별 타자 급수 취득 &amp; 선물 수령 체크 명단 출력 (1·2·3급)
            </h4>
            <p className="text-[11px] text-stone-500 font-sans">
              1급 학생은 1·2·3급 선물을 모두 받을 수 있도록 급수별 체크박스를 제공합니다.{' '}
              <strong className="text-indigo-700">
                {layoutMode === 'paired'
                  ? 'A4 용지를 위(앞반)·아래(뒷반)로 나누어 2반씩 1장'
                  : '한 반당 A4 1페이지씩'}
              </strong>{' '}
              인쇄됩니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Layout mode toggle */}
            <div className="inline-flex p-0.5 bg-stone-100 rounded-xl border border-stone-200 text-[11px]">
              <button
                type="button"
                onClick={() => handleModeChange('paired')}
                className={`px-2.5 py-1.5 rounded-lg font-black transition-all cursor-pointer ${
                  layoutMode === 'paired'
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                위·아래 2반씩 1장
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('single')}
                className={`px-2.5 py-1.5 rounded-lg font-black transition-all cursor-pointer ${
                  layoutMode === 'single'
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                1반씩 1장
              </button>
            </div>

            {selectedKey !== 'all' && (selectedPairGroup || selectedSingleGroup) && (
              <button
                type="button"
                disabled={
                  layoutMode === 'single'
                    ? (selectedSingleGroup?.certifiedStudents.length ?? 0) === 0
                    : (selectedPairGroup?.totalCertified ?? 0) === 0
                }
                onClick={() => triggerPrint(layoutMode, selectedKey)}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-black transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>
                  {layoutMode === 'paired'
                    ? `${selectedPairGroup?.pairLabel} 인쇄 (1장)`
                    : `${selectedSingleGroup?.classLabel} 인쇄 (1장)`}
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={totalPrintableSheets === 0}
              onClick={() => triggerPrint(layoutMode, 'all')}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-40 text-white text-xs font-black transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>
                모두 인쇄 ({totalPrintableSheets}장 ·{' '}
                {layoutMode === 'paired' ? '위·아래 2반씩' : '반당 1장'})
              </span>
            </button>
          </div>
        </div>

        {/* Selector Controls */}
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
                    {layoutMode === 'paired' ? '학년·학과(2반 묶음) 선택:' : '학년-반 선택:'}
                  </span>
                  <select
                    value={selectedKey}
                    onChange={(e) => setSelectedKey(e.target.value)}
                    className="bg-white border border-stone-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-stone-800 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="all">
                      전체 모두 보기 ({totalPrintableSheets}장 ·{' '}
                      {layoutMode === 'paired' ? '위·아래 2반씩' : '1반씩'})
                    </option>
                    {layoutMode === 'paired'
                      ? gradeBucketsPaired.map(([gradeNum, list]) => (
                          <optgroup key={gradeNum} label={`${gradeNum}학년`}>
                            {list.map((p) => (
                              <option key={p.pairKey} value={p.pairKey}>
                                {p.gradeNum}학년 {p.departmentLabel} ({p.shortPairLabel} · 총 {p.totalCertified}명)
                              </option>
                            ))}
                          </optgroup>
                        ))
                      : gradeBucketsSingle.map(([gradeNum, list]) => (
                          <optgroup key={gradeNum} label={`${gradeNum}학년`}>
                            {list.map((c) => (
                              <option key={c.classKey} value={c.classKey}>
                                {c.classLabel} ({formatDeptWithGwa(c.department)} · 취득 {c.certifiedStudents.length}명)
                              </option>
                            ))}
                          </optgroup>
                        ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-bold text-stone-500">
                  <span className="inline-flex items-center gap-1 text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-lg">
                    <Gift className="h-3 w-3" />
                    1급: 1·2·3급 선물 / 2급: 2·3급 / 3급: 3급
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    타자 꿈나무·제외자 미포함
                  </span>
                </div>
              </div>

              {/* Quick Pill Grid */}
              <div className="space-y-2 pt-2 border-t border-stone-200/70">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedKey('all')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-all cursor-pointer border ${
                      selectedKey === 'all'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                        : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    전체 ({totalPrintableSheets}장)
                  </button>
                </div>

                {layoutMode === 'paired' ? (
                  <div className="space-y-1.5">
                    {gradeBucketsPaired.map(([gradeNum, list]) => (
                      <div key={gradeNum} className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10.5px] font-black text-stone-500 w-11 shrink-0">
                          {gradeNum}학년
                        </span>
                        {list.map((p) => {
                          const isSelected = selectedKey === p.pairKey;
                          return (
                            <button
                              key={p.pairKey}
                              type="button"
                              onClick={() => setSelectedKey(p.pairKey)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border flex items-center gap-1.5 ${
                                isSelected
                                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                  : 'bg-white text-stone-700 border-stone-200 hover:border-indigo-300 hover:bg-indigo-50/40'
                              }`}
                            >
                              <span>
                                {p.shortPairLabel} ({p.departmentLabel})
                              </span>
                              <span
                                className={`text-[9.5px] font-mono px-1 rounded ${
                                  isSelected ? 'bg-white/20 text-white' : 'bg-indigo-50 text-indigo-700'
                                }`}
                              >
                                {p.totalCertified}명
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {gradeBucketsSingle.map(([gradeNum, list]) => (
                      <div key={gradeNum} className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10.5px] font-black text-stone-500 w-11 shrink-0">
                          {gradeNum}학년
                        </span>
                        {list.map((c) => {
                          const isSelected = selectedKey === c.classKey;
                          const isEmpty = c.certifiedStudents.length === 0;
                          return (
                            <button
                              key={c.classKey}
                              type="button"
                              onClick={() => setSelectedKey(c.classKey)}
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
                )}
              </div>
            </div>

            {/* Live Screen Preview */}
            {selectedKey === 'all' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="font-bold text-stone-600">
                    전체 인쇄 미리보기 — 총{' '}
                    <strong className="text-indigo-700 font-mono">{totalPrintableSheets}장</strong> (
                    {layoutMode === 'paired' ? 'A4 상단 앞반 · 하단 뒷반' : '한 반당 1장'})
                  </span>
                  <span className="text-[10.5px] text-stone-400 font-medium">
                    각 반 학번 오름차순 정렬
                  </span>
                </div>

                {totalPrintableSheets === 0 ? (
                  <div className="py-10 text-center text-xs text-stone-400 font-semibold bg-stone-50/50 rounded-xl border border-dashed border-stone-200">
                    급수(1·2·3급) 취득 학생이 있는 반이 없습니다.
                  </div>
                ) : (
                  <div className="max-h-[560px] overflow-y-auto space-y-5 pr-1 bg-stone-100/70 p-4 rounded-2xl border border-stone-200/80">
                    {layoutMode === 'paired'
                      ? classPairs.map((pair) => (
                          <PairedClassRosterSheet key={pair.pairKey} pair={pair} printDate={printDate} isPreview />
                        ))
                      : printableSingleClasses.map((cls) => (
                          <SingleClassRosterSheet key={cls.classKey} cls={cls} printDate={printDate} isPreview />
                        ))}
                  </div>
                )}
              </div>
            ) : layoutMode === 'paired' && selectedPairGroup ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="font-bold text-stone-600">
                    <strong className="text-indigo-700">
                      {selectedPairGroup.gradeNum}학년 {selectedPairGroup.departmentLabel} ({selectedPairGroup.shortPairLabel})
                    </strong>{' '}
                    인쇄 미리보기 (1장 · 위 앞반 / 아래 뒷반)
                  </span>
                  <span className="text-[10.5px] text-stone-400 font-medium">
                    학번 오름차순 정렬
                  </span>
                </div>
                <div className="bg-stone-100/70 p-4 rounded-2xl border border-stone-200/80">
                  <PairedClassRosterSheet pair={selectedPairGroup} printDate={printDate} isPreview />
                </div>
              </div>
            ) : layoutMode === 'single' && selectedSingleGroup ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="font-bold text-stone-600">
                    <strong className="text-indigo-700">{selectedSingleGroup.classLabel}</strong> 인쇄 미리보기 (1장)
                  </span>
                  <span className="text-[10.5px] text-stone-400 font-medium">
                    학번 오름차순 정렬
                  </span>
                </div>
                <div className="bg-stone-100/70 p-4 rounded-2xl border border-stone-200/80">
                  <SingleClassRosterSheet cls={selectedSingleGroup} printDate={printDate} isPreview />
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Dedicated Portal Print Root */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div id="class-cert-print-root">
            {sheetsToPrint.mode === 'paired'
              ? sheetsToPrint.items.map((pair) => (
                  <PairedClassRosterSheet key={pair.pairKey} pair={pair} printDate={printDate} />
                ))
              : sheetsToPrint.items.map((cls) => (
                  <SingleClassRosterSheet key={cls.classKey} cls={cls} printDate={printDate} />
                ))}
          </div>,
          document.body
        )}
    </>
  );
}
