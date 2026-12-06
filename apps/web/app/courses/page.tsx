'use client';

import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { CourseCard, CourseCardSkeleton } from '../../components/CourseCard';
import { CourseItem, apiFetch } from '../../lib/api';

export default function CatalogPage() {
  const [q, setQ] = useState('');
  const [level, setLevel] = useState('');
  const [skill, setSkill] = useState('');
  const [minRating, setMinRating] = useState('');
  const [skills, setSkills] = useState<{ id: string; name: string }[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ id: string; name: string }[]>('/courses/skills')
      .then(setSkills)
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (level) params.set('level', level);
    if (skill) params.set('skill', skill);
    if (minRating) params.set('minRating', minRating);

    apiFetch<CourseItem[]>(`/search/courses?${params.toString()}`)
      .then((res) => {
        if (!cancelled) setCourses(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [q, level, skill, minRating]);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Course Catalog</h1>
        <p className="text-sm text-slate-500">
          Typo-tolerant search & instant filtering across skills, difficulty levels, and ratings
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search courses (e.g. FastAPI, Python, PostgreSQL)..."
            className="w-full border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-sm"
          />
        </div>

        <select
          aria-label="Filter by level"
          value={level}
          onChange={(e) => setLevel(e.target.value)}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
        >
          <option value="">All Levels</option>
          <option value="BEGINNER">Beginner</option>
          <option value="INTERMEDIATE">Intermediate</option>
          <option value="ADVANCED">Advanced</option>
        </select>

        <div className="flex gap-2">
          <select
            aria-label="Filter by skill"
            value={skill}
            onChange={(e) => setSkill(e.target.value)}
            className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
          >
            <option value="">All Skills</option>
            {skills.map((s) => (
              <option key={s.id} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Minimum rating"
            value={minRating}
            onChange={(e) => setMinRating(e.target.value)}
            className="border border-slate-300 rounded-lg px-2 py-2 text-sm bg-white"
          >
            <option value="">Any ★</option>
            <option value="4">4+ ★</option>
            <option value="4.5">4.5+ ★</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {loading ? (
          Array.from({ length: 8 }).map((_, i) => <CourseCardSkeleton key={i} />)
        ) : courses.length === 0 ? (
          <div className="col-span-full text-center py-12 bg-white rounded-xl border border-slate-200 text-slate-500 text-sm">
            No courses matched your filters. Try clearing a filter!
          </div>
        ) : (
          courses.map((c) => <CourseCard key={c.id} course={c} />)
        )}
      </div>
    </div>
  );
}
