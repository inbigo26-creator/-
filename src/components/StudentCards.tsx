/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { StudentStats } from '../types';
import { Trophy, Award, Sprout } from 'lucide-react';
import { getMonthNumber } from '../data';

interface StudentCardsProps {
  stats: StudentStats;
  title: string;
  type: 'english' | 'korean';
  gradeAverage?: number;
  schoolAverage?: number;
}

export const StudentStatsCard: React.FC<StudentCardsProps> = ({ stats, title, type, gradeAverage, schoolAverage }) => {
  const { currentLevel, nextLevel, nextLevelNeeded, percentToNext } = stats;

  const isEnglish = type === 'english';
  const unit = '타/분';

  // 1. Sort valid test records chronologically
  const validHistory = useMemo(() => {
    return (stats.history || [])
      .filter(h => h && h.speed > 0)
      .sort((a, b) => getMonthNumber(a.month) - getMonthNumber(b.month));
  }, [stats.history]);

  // 2. Determine 최초 기록 (첫 응시 기록) and 최고 기록
  const initialRecord = validHistory.length > 0 ? validHistory[0] : null;
  const initialSpeed = stats.initialSpeed > 0 ? stats.initialSpeed : (initialRecord ? initialRecord.speed : 0);
  const maxSpeed = stats.maxSpeed > 0 ? stats.maxSpeed : (validHistory.length > 0 ? Math.max(...validHistory.map(h => h.speed)) : 0);

  // 3. 성장 = 최고 - 최초 (수식 설명 문구 없이 수치만 계산)
  const hasValidGrowth = initialSpeed > 0 && maxSpeed > 0;
  const growth = hasValidGrowth ? (maxSpeed - initialSpeed) : 0;
  const isPositiveGrowth = hasValidGrowth && growth > 0;
  const isNegativeGrowth = hasValidGrowth && growth < 0;
  const isZeroGrowth = hasValidGrowth && growth === 0;

  // 4. 5월부터 10월까지의 6개월 챌린지 월 목록
  const challengeMonths = ['5월', '6월', '7월', '8월', '9월', '10월'];

  // 5. 각 월별 기록 맵 매핑
  const monthlySpeedMap = useMemo(() => {
    const map: Record<string, number> = {};
    validHistory.forEach(h => {
      if (h.speed > 0) {
        map[h.month] = h.speed;
      }
    });
    return map;
  }, [validHistory]);

  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-emerald-100 bg-linear-to-b from-white to-emerald-50/5 hover:shadow-md transition-shadow">
      {/* Header section */}
      <div className="flex justify-between items-start mb-6">
        <div>
          <h3 className={`font-bold text-xs uppercase tracking-wider mb-1 flex items-center gap-1 ${
            isEnglish ? 'text-emerald-600 font-bold' : 'text-green-600 font-bold'
          }`}>
            <Sprout className="h-3.5 w-3.5 animate-pulse text-emerald-500 shrink-0" />
            {isEnglish ? 'English Typing' : 'Korean Typing'}
          </h3>
          <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">{title}</h2>
        </div>
        
        {/* Tier stamp badge styled as a premium pill */}
        <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-tight shrink-0 ${
          currentLevel.toLowerCase().includes('gold') || currentLevel.includes('1급') ? 'bg-amber-100 text-amber-800 border border-amber-200' :
          currentLevel.toLowerCase().includes('silver') || currentLevel.includes('2급') ? 'bg-slate-200 text-slate-700 border border-slate-300' :
          currentLevel.toLowerCase().includes('bronze') || currentLevel.includes('3급') ? 'bg-orange-100 text-orange-800 border border-orange-200' :
          currentLevel.toLowerCase().includes('platinum') ? 'bg-teal-100 text-teal-800 border border-teal-200' :
          currentLevel.toLowerCase().includes('diamond') ? 'bg-cyan-100 text-cyan-850 border border-cyan-200' :
          'bg-stone-100 text-stone-700 border border-stone-200'
        }`}>
          {currentLevel}
        </span>
      </div>

      <div className="space-y-6">
        {/* Stats segment with 3 columns: 맨 왼쪽 최초 기록, 그 다음 최고 기록, 그 다음 성장 */}
        <div className="grid grid-cols-3 gap-3">
          {/* 1. 최초 기록 */}
          <div className="p-4 bg-stone-50 rounded-2xl border border-stone-100 text-center md:text-left">
            <p className="text-[11px] text-stone-500 font-bold mb-1 uppercase tracking-wide">최초 기록</p>
            <p className="text-xl sm:text-2xl font-black text-slate-900 font-mono tracking-tight">
              {initialSpeed > 0 ? (
                <>
                  {initialSpeed}
                  <span className="text-[11px] font-normal text-stone-400 ml-0.5">{unit}</span>
                </>
              ) : (
                <span className="text-stone-400">-</span>
              )}
            </p>
          </div>

          {/* 2. 최고 기록 */}
          <div className="p-4 bg-stone-50 rounded-2xl border border-stone-100 text-center md:text-left">
            <p className="text-[11px] text-stone-500 font-bold mb-1 uppercase tracking-wide inline-flex items-center gap-1">
              <Trophy className="h-3 w-3 text-amber-500 shrink-0" />
              최고 기록
            </p>
            <p className="text-xl sm:text-2xl font-black text-slate-900 font-mono tracking-tight">
              {maxSpeed > 0 ? (
                <>
                  {maxSpeed}
                  <span className="text-[11px] font-normal text-stone-400 ml-0.5">{unit}</span>
                </>
              ) : (
                <span className="text-stone-400">-</span>
              )}
            </p>
          </div>

          {/* 3. 성장 (수식 멘트 없이 성장만 표시) */}
          <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100/50 text-center md:text-left flex flex-col justify-between">
            <p className="text-[11px] text-emerald-700 font-bold mb-1 uppercase tracking-wide">성장</p>
            {hasValidGrowth ? (
              isPositiveGrowth ? (
                <p className="text-xl sm:text-2xl font-black text-emerald-600 font-mono tracking-tight">
                  +{growth}
                  <span className="text-[11px] font-bold ml-0.5">{unit}</span>
                </p>
              ) : isNegativeGrowth ? (
                <p className="text-xl sm:text-2xl font-black text-rose-600 font-mono tracking-tight">
                  -{Math.abs(growth)}
                  <span className="text-[11px] font-bold ml-0.5">{unit}</span>
                </p>
              ) : (
                <p className="text-xl sm:text-2xl font-black text-slate-400 font-mono tracking-tight">
                  0
                  <span className="text-[11px] font-semibold ml-0.5">{unit}</span>
                </p>
              )
            ) : (
              <p className="text-xl sm:text-2xl font-black text-slate-400 font-mono tracking-tight">
                -
              </p>
            )}
          </div>
        </div>

        {/* 6칸 월별 기록: 5월부터 10월까지, 결시는 그냥 - 로만 표시 */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wide">
            월별 기록
          </p>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {challengeMonths.map(month => {
              const speed = monthlySpeedMap[month];
              const hasRecord = speed !== undefined && speed > 0;
              const isHighest = hasRecord && maxSpeed > 0 && speed === maxSpeed;

              return (
                <div 
                  key={month}
                  className={`p-3 rounded-2xl border text-center transition-all ${
                    hasRecord 
                      ? 'bg-stone-50/80 border-stone-200/90 shadow-3xs' 
                      : 'bg-stone-50/25 border-dashed border-stone-200/60'
                  }`}
                >
                  <span className="text-[11px] font-bold text-stone-500 block mb-1">
                    {month}
                  </span>
                  <div className="flex items-center justify-center font-mono">
                    {hasRecord ? (
                      <span className={`text-base sm:text-lg font-black tracking-tight ${
                        isHighest ? 'text-amber-600' : 'text-slate-900'
                      }`}>
                        {speed}
                        <span className="text-[10px] font-normal text-stone-400 ml-0.5">{unit}</span>
                      </span>
                    ) : (
                      <span className="text-base sm:text-lg font-bold text-stone-350">
                        -
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Progress block bar */}
        {nextLevel ? (
          <div className="space-y-3">
            <div className="flex justify-between items-end text-xs font-bold uppercase tracking-widest text-slate-400">
              <span className="flex items-center gap-1">
                <Award className={`h-4 w-4 ${isEnglish ? 'text-emerald-500' : 'text-green-500'}`} />
                Next Level: {nextLevel}
              </span>
              <span>{nextLevelNeeded && nextLevelNeeded > 0 ? `${nextLevelNeeded} ${unit} 남음` : '최고등급 달성'}</span>
            </div>
            
            <div className="h-2 w-full bg-stone-100 rounded-full overflow-hidden">
              <div 
                className={`h-full rounded-full transition-all duration-700 ease-out ${
                  isEnglish ? 'bg-emerald-500' : 'bg-green-500'
                }`}
                style={{ width: `${percentToNext}%` }}
              />
            </div>
            
            <p className="text-[11px] text-stone-500 text-center leading-relaxed">
              목표 등급까지 {percentToNext}% 완료
            </p>
          </div>
        ) : (
          <div className="p-3 bg-emerald-50/20 border border-emerald-100 rounded-2xl text-center">
            <span className="text-xs text-emerald-600 font-bold block">
              🎉 최고 등급 달성! 타자 성장 마스터완료
            </span>
          </div>
        )}

        {/* 📊 Classmate and School Averages comparison section */}
        {(gradeAverage !== undefined || schoolAverage !== undefined) && (
          <div className="mt-2 pt-4 border-t border-stone-100 flex flex-col gap-2 font-sans">
            <p className="text-[10px] font-extrabold text-stone-400 uppercase tracking-widest leading-none mb-1">
              📈 학년 및 전교생 성적 비교
            </p>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="p-2 py-1.5 bg-slate-50 border border-slate-100 rounded-xl">
                <span className="text-[9.5px] text-stone-450 font-bold block">학년 전체 평균</span>
                <span className="text-[13px] font-black text-indigo-700 font-mono">
                  {gradeAverage !== undefined && gradeAverage > 0 ? `${gradeAverage} 타/분` : '-'}
                </span>
              </div>
              <div className="p-2 py-1.5 bg-slate-50 border border-slate-100 rounded-xl">
                <span className="text-[9.5px] text-stone-450 font-bold block">전교생 평균</span>
                <span className="text-[13px] font-black text-violet-750 font-mono">
                  {schoolAverage !== undefined && schoolAverage > 0 ? `${schoolAverage} 타/분` : '-'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
