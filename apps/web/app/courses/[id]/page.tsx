'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Bookmark, CheckCircle2, PlayCircle, Star } from 'lucide-react';
import { useAuth } from '../../../components/AuthContext';
import { CourseCard } from '../../../components/CourseCard';
import { CourseItem, apiFetch, trackInteraction } from '../../../lib/api';

export default function CourseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [course, setCourse] = useState<CourseItem | null>(null);
  const [similar, setSimilar] = useState<CourseItem[]>([]);
  const [enrolled, setEnrolled] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [wishlisted, setWishlisted] = useState(false);
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  const loadCourse = async () => {
    const data = await apiFetch<CourseItem>(`/courses/${id}`);
    setCourse(data);
    const sim = await apiFetch<{ items: string[] }>(`/reco/similar?course_id=${encodeURIComponent(id)}&k=4`);
    if (sim.items?.length) {
      const details = await apiFetch<CourseItem[]>(
        `/courses/batch?ids=${encodeURIComponent(sim.items.join(','))}`,
      );
      setSimilar(details);
    }
  };

  useEffect(() => {
    loadCourse().catch(() => {});
  }, [id]);

  useEffect(() => {
    if (!user || !id) return;
    trackInteraction(id, 'view');
    apiFetch<{ enrollment: any }>(`/enrollments/${id}/status`)
      .then((res) => {
        setEnrolled(Boolean(res.enrollment));
        setCompleted(res.enrollment?.status === 'COMPLETED');
      })
      .catch(() => {});
    apiFetch<any[]>('/wishlists/my')
      .then((list) => {
        setWishlisted(list.some((w) => w.courseId === id));
      })
      .catch(() => {});
  }, [user, id]);

  const handleEnroll = async () => {
    if (!user) {
      router.push('/login');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/enrollments', {
        method: 'POST',
        body: JSON.stringify({ courseId: id }),
      });
      setEnrolled(true);
      router.push(`/courses/${id}/learn`);
    } finally {
      setBusy(false);
    }
  };

  const handleWishlist = async () => {
    if (!user) {
      router.push('/login');
      return;
    }
    const res = await apiFetch<{ wishlisted: boolean }>('/wishlists/toggle', {
      method: 'POST',
      body: JSON.stringify({ courseId: id }),
    });
    setWishlisted(res.wishlisted);
  };

  const handleRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push('/login');
      return;
    }
    await apiFetch('/ratings', {
      method: 'POST',
      body: JSON.stringify({ courseId: id, stars, comment }),
    });
    setComment('');
    await loadCourse();
  };

  if (!course) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-10 animate-pulse space-y-4">
        <div className="h-8 bg-slate-200 rounded w-1/2" />
        <div className="h-48 bg-slate-200 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-10">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="bg-indigo-50 text-indigo-700 font-semibold px-2.5 py-1 rounded-full">
              {course.level}
            </span>
            {course.skills.map((s) => (
              <span key={s} className="bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full">
                {s}
              </span>
            ))}
          </div>

          <h1 className="text-2xl md:text-3xl font-bold text-slate-900">{course.title}</h1>
          {course.subtitle && <p className="text-slate-600 text-sm md:text-base">{course.subtitle}</p>}
          <p className="text-slate-700 text-sm leading-relaxed">{course.desc}</p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {enrolled ? (
              <Link
                href={`/courses/${id}/learn`}
                className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm px-5 py-2.5 rounded-xl"
              >
                {completed ? <CheckCircle2 className="w-4 h-4" /> : <PlayCircle className="w-4 h-4" />}
                {completed ? 'Review Course & Certificate' : 'Continue Learning'}
              </Link>
            ) : (
              <button
                onClick={handleEnroll}
                disabled={busy}
                className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm px-5 py-2.5 rounded-xl"
              >
                <PlayCircle className="w-4 h-4" />
                {busy ? 'Enrolling...' : 'Enroll Now'}
              </button>
            )}

            <button
              onClick={handleWishlist}
              className={`inline-flex items-center gap-1.5 border text-sm font-medium px-4 py-2.5 rounded-xl ${
                wishlisted
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Bookmark className="w-4 h-4" />
              {wishlisted ? 'Wishlisted' : 'Save to Wishlist'}
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {course.thumbUrl && (
            <img
              src={course.thumbUrl}
              alt={course.title}
              className="w-full h-48 object-cover rounded-xl border border-slate-200"
            />
          )}
          <div className="text-xs text-slate-600 flex items-center justify-between bg-slate-50 px-3 py-2 rounded-lg">
            <span>Instructor: {course.author?.name || 'LMS Faculty'}</span>
            <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              {course.avgRating ? course.avgRating.toFixed(1) : 'New'} ({course.ratingCount || 0})
            </span>
          </div>
        </div>
      </div>

      {/* Syllabus */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <h2 className="text-lg font-bold text-slate-900">
          Course Syllabus ({course.lessons?.length || 0} lessons)
        </h2>
        <div className="divide-y divide-slate-100">
          {(course.lessons || []).map((lesson: any, idx: number) => (
            <div key={lesson.id} className="py-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="h-7 w-7 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold flex items-center justify-center">
                  {idx + 1}
                </span>
                <div>
                  <div className="font-medium text-sm text-slate-900">{lesson.title}</div>
                  <div className="text-xs text-slate-500">Duration: {lesson.durationS}s</div>
                </div>
              </div>
              {enrolled && (
                <Link
                  href={`/courses/${id}/learn?lesson=${lesson.id}`}
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  Open lesson →
                </Link>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Ratings */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <h2 className="text-lg font-bold text-slate-900">Student Reviews</h2>
        {user && (
          <form onSubmit={handleRating} className="flex flex-col sm:flex-row gap-3 bg-slate-50 p-3 rounded-xl">
            <select
              aria-label="Star rating"
              value={stars}
              onChange={(e) => setStars(Number(e.target.value))}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} Stars
                </option>
              ))}
            </select>
            <input
              type="text"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share your feedback on this course..."
              className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            />
            <button
              type="submit"
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2 rounded-lg"
            >
              Submit Rating
            </button>
          </form>
        )}

        <div className="space-y-3">
          {(course.ratings || []).length === 0 ? (
            <p className="text-sm text-slate-500">No reviews yet. Be the first to rate this course!</p>
          ) : (
            (course.ratings || []).map((r: any) => (
              <div key={r.id} className="border-b border-slate-100 pb-3 last:border-none">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <span>{r.user?.name || 'Learner'}</span>
                  <span className="text-amber-600">{'★'.repeat(r.stars)}</span>
                </div>
                {r.comment && <p className="text-sm text-slate-600 mt-1">{r.comment}</p>}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Slot: Similar Courses */}
      {similar.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-slate-900">Similar Courses</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            {similar.map((c) => (
              <CourseCard key={c.id} course={c} sourceSlot="course_similar" />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
