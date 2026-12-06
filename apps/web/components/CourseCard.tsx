'use client';

import Link from 'next/link';
import { Star } from 'lucide-react';
import { CourseItem, trackInteraction } from '../lib/api';

const LEVEL_COLORS: Record<string, string> = {
  BEGINNER: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  INTERMEDIATE: 'bg-amber-50 text-amber-700 border-amber-200',
  ADVANCED: 'bg-purple-50 text-purple-700 border-purple-200',
};

export function CourseCard({
  course,
  sourceSlot,
}: {
  course: CourseItem;
  sourceSlot?: string;
}) {
  const handleClick = () => {
    if (sourceSlot) {
      trackInteraction(course.id, 'reco_click', { slot: sourceSlot });
    }
  };

  return (
    <Link
      href={`/courses/${course.id}`}
      onClick={handleClick}
      className="group flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden hover:shadow-md hover:border-indigo-300 transition-all"
    >
      <div className="relative h-36 bg-slate-100 overflow-hidden">
        {course.thumbUrl ? (
          <img
            src={course.thumbUrl}
            alt={course.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">
            Course Preview
          </div>
        )}
        <span
          className={`absolute top-2.5 left-2.5 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
            LEVEL_COLORS[course.level] || 'bg-slate-100 text-slate-700'
          }`}
        >
          {course.level}
        </span>
      </div>

      <div className="p-3.5 flex flex-col flex-1 justify-between gap-2">
        <div>
          <h3 className="font-semibold text-sm text-slate-900 line-clamp-2 group-hover:text-indigo-600">
            {course.title}
          </h3>
          {course.subtitle && (
            <p className="text-xs text-slate-500 mt-1 line-clamp-2">{course.subtitle}</p>
          )}
        </div>

        <div className="space-y-2 pt-1">
          <div className="flex flex-wrap gap-1">
            {(course.skills || []).slice(0, 3).map((skill) => (
              <span
                key={skill}
                className="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md"
              >
                {skill}
              </span>
            ))}
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-2">
            <span className="inline-flex items-center gap-1 font-medium text-amber-600">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              {course.avgRating ? course.avgRating.toFixed(1) : 'New'}
              {course.ratingCount ? ` (${course.ratingCount})` : ''}
            </span>
            <span className="text-indigo-600 font-medium group-hover:underline">View course →</span>
          </div>
        </div>
      </div>
    </Link>
  );
}

export function CourseCardSkeleton() {
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse">
      <div className="h-36 bg-slate-200" />
      <div className="p-3.5 space-y-2">
        <div className="h-4 bg-slate-200 rounded w-3/4" />
        <div className="h-3 bg-slate-100 rounded w-full" />
        <div className="h-5 bg-slate-100 rounded w-1/2 mt-2" />
      </div>
    </div>
  );
}
