'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Sparkles, Target, TrendingUp } from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import { CourseCard, CourseCardSkeleton } from '../components/CourseCard';
import { CourseItem, apiFetch } from '../lib/api';

interface CareerPath {
  id: string;
  name: string;
  targetSkills: string[];
}

export default function HomePage() {
  const { user, login } = useAuth();
  const [loading, setLoading] = useState(true);
  const [forYou, setForYou] = useState<CourseItem[]>([]);
  const [becauseAnchor, setBecauseAnchor] = useState<CourseItem | null>(null);
  const [becauseCourses, setBecauseCourses] = useState<CourseItem[]>([]);
  const [careerPaths, setCareerPaths] = useState<CareerPath[]>([]);
  const [selectedPathId, setSelectedPathId] = useState<string>('');
  const [userSkills, setUserSkills] = useState<string[]>([]);
  const [missingSkills, setMissingSkills] = useState<string[]>([]);
  const [skillGapCourses, setSkillGapCourses] = useState<CourseItem[]>([]);

  const activeUserId = user?.id || 'u_student_1';

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const [recUser, paths, enrollments] = await Promise.all([
          apiFetch<{ items: string[] }>(`/reco/user?user_id=${encodeURIComponent(activeUserId)}&k=8`),
          apiFetch<CareerPath[]>('/courses/career-paths'),
          user
            ? apiFetch<any[]>('/enrollments/my').catch(() => [])
            : Promise.resolve([]),
        ]);

        if (cancelled) return;
        setCareerPaths(paths);
        if (paths.length > 0 && !selectedPathId) {
          setSelectedPathId(paths[0].id);
        }

        const recIds = recUser.items || [];
        const recDetails = recIds.length
          ? await apiFetch<CourseItem[]>(`/courses/batch?ids=${encodeURIComponent(recIds.join(','))}`)
          : [];
        if (cancelled) return;
        setForYou(recDetails);

        const learnedSkills = new Set<string>();
        for (const e of enrollments) {
          for (const s of e.course?.skills || []) {
            learnedSkills.add(s);
          }
        }
        if (learnedSkills.size === 0) {
          learnedSkills.add('Python');
        }
        setUserSkills(Array.from(learnedSkills));

        // Anchor "Because you watched..." on user's latest enrollment or default c_python_ml
        const anchorId = enrollments[0]?.courseId || 'c_python_ml';
        const [anchor, simRes] = await Promise.all([
          apiFetch<CourseItem>(`/courses/${anchorId}`).catch(() => null),
          apiFetch<{ items: string[] }>(`/reco/similar?course_id=${encodeURIComponent(anchorId)}&k=4`),
        ]);
        if (cancelled) return;
        setBecauseAnchor(anchor);

        const simIds = simRes.items || [];
        const simDetails = simIds.length
          ? await apiFetch<CourseItem[]>(`/courses/batch?ids=${encodeURIComponent(simIds.join(','))}`)
          : [];
        if (!cancelled) setBecauseCourses(simDetails);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [activeUserId, user]);

  const activePath = useMemo(
    () => careerPaths.find((p) => p.id === selectedPathId) || null,
    [careerPaths, selectedPathId],
  );

  useEffect(() => {
    if (!activePath) return;
    let cancelled = false;
    async function loadSkillGap() {
      const res = await apiFetch<{ items: string[]; missing_skills?: string[]; missing?: string[] }>(
        '/reco/skillgap',
        {
          method: 'POST',
          body: JSON.stringify({
            user_skills: userSkills,
            target_skills: activePath!.targetSkills,
            k: 4,
          }),
        },
      );
      if (cancelled) return;
      setMissingSkills(
        res.missing_skills ||
          res.missing ||
          activePath!.targetSkills.filter((s) => !userSkills.includes(s)),
      );
      const ids = res.items || [];
      const details = ids.length
        ? await apiFetch<CourseItem[]>(`/courses/batch?ids=${encodeURIComponent(ids.join(','))}`)
        : [];
      if (!cancelled) setSkillGapCourses(details);
    }
    loadSkillGap().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activePath, userSkills]);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-10">
      {/* Hero Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-violet-700 text-white p-6 md:p-8 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider bg-white/15 px-3 py-1 rounded-full">
            <Sparkles className="w-3.5 h-3.5" />
            Hybrid AI Learning Engine
          </div>
          <h1 className="text-2xl md:text-3xl font-bold">
            {user ? `Welcome back, ${user.name || user.email}` : 'Learn faster with personalized course discovery'}
          </h1>
          <p className="text-indigo-100 text-sm md:text-base">
            Explore curated courses, interactive video lessons, mastery quizzes, and real-time hybrid recommendations tailored to your skill gaps.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/courses"
            className="bg-white text-indigo-700 hover:bg-indigo-50 font-semibold text-sm px-4 py-2.5 rounded-xl transition-colors"
          >
            Browse Catalog
          </Link>
          {!user && (
            <button
              onClick={() => login('student@lms.dev', 'Student123!')}
              className="bg-indigo-500/40 hover:bg-indigo-500/60 border border-white/30 text-white font-semibold text-sm px-4 py-2.5 rounded-xl transition-colors"
            >
              Demo Student Sign-In
            </button>
          )}
        </div>
      </section>

      {/* Slot 1: Recommended For You */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-600" />
              Recommended for you
            </h2>
            <p className="text-xs text-slate-500">
              Blended collaborative co-occurrence + TF-IDF content similarity
            </p>
          </div>
          <Link href="/courses" className="text-sm font-medium text-indigo-600 hover:underline">
            Explore all →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          {loading
            ? Array.from({ length: 4 }).map((_, i) => <CourseCardSkeleton key={i} />)
            : forYou.slice(0, 4).map((c) => <CourseCard key={c.id} course={c} sourceSlot="home_for_you" />)}
        </div>
      </section>

      {/* Slot 2: Because You Watched */}
      {becauseAnchor && (
        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-emerald-600" />
              Because you watched <span className="text-indigo-600">{becauseAnchor.title}</span>
            </h2>
            <p className="text-xs text-slate-500">Item-to-item similar courses</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            {becauseCourses.map((c) => (
              <CourseCard key={c.id} course={c} sourceSlot="because_you_watched" />
            ))}
          </div>
        </section>
      )}

      {/* Slot 3: Skill-Gap Suggestions */}
      <section className="space-y-4 bg-white border border-slate-200 rounded-2xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Target className="w-5 h-5 text-violet-600" />
              Skill-Gap Suggestions
            </h2>
            <p className="text-xs text-slate-500">
              Compare your current skills against a target career path to close missing competencies
            </p>
          </div>

          <select
            aria-label="Target career path"
            value={selectedPathId}
            onChange={(e) => setSelectedPathId(e.target.value)}
            className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white font-medium text-slate-800"
          >
            {careerPaths.map((p) => (
              <option key={p.id} value={p.id}>
                Target Role: {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-600">Your skills:</span>
          {userSkills.map((s) => (
            <span key={s} className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full">
              ✓ {s}
            </span>
          ))}
          {missingSkills.length > 0 && (
            <>
              <span className="font-semibold text-slate-600 ml-2">Missing gaps:</span>
              {missingSkills.map((s) => (
                <span key={s} className="bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 rounded-full">
                  + {s}
                </span>
              ))}
            </>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 pt-2">
          {skillGapCourses.map((c) => (
            <CourseCard key={c.id} course={c} sourceSlot="skill_gap" />
          ))}
        </div>
      </section>
    </div>
  );
}
