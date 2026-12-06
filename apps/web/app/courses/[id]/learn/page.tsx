'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Award, CheckCircle2, HelpCircle, Play, X } from 'lucide-react';
import { useAuth } from '../../../../components/AuthContext';
import { CourseItem, apiFetch, trackInteraction } from '../../../../lib/api';

export default function LearnCoursePage() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const [course, setCourse] = useState<CourseItem | null>(null);
  const [activeLessonId, setActiveLessonId] = useState<string>('');
  const [progressMap, setProgressMap] = useState<Record<string, { completed: boolean; secondsWatched: number }>>({});
  const [certificate, setCertificate] = useState<any>(null);
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [quizResult, setQuizResult] = useState<any>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastReportedRef = useRef<number>(0);

  const loadAll = async () => {
    const c = await apiFetch<CourseItem>(`/courses/${id}`);
    setCourse(c);
    const requestedLesson = searchParams.get('lesson');
    if (requestedLesson) {
      setActiveLessonId(requestedLesson);
    } else if (c.lessons && c.lessons.length > 0 && !activeLessonId) {
      setActiveLessonId(c.lessons[0].id);
    }

    if (user) {
      const status = await apiFetch<{ enrollment: any; certificate: any }>(`/enrollments/${id}/status`).catch(
        () => ({ enrollment: null, certificate: null }),
      );
      const map: Record<string, { completed: boolean; secondsWatched: number }> = {};
      for (const p of status.enrollment?.progress || []) {
        map[p.lessonId] = { completed: p.completed, secondsWatched: p.secondsWatched };
      }
      setProgressMap(map);
      setCertificate(status.certificate);
    }
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, [id, user]);

  const activeLesson = useMemo(
    () => (course?.lessons || []).find((l: any) => l.id === activeLessonId) || course?.lessons?.[0] || null,
    [course, activeLessonId],
  );

  const activeQuiz = useMemo(() => {
    const quizzes = course?.quizzes || [];
    return quizzes.find((q: any) => q.lessonId === activeLesson?.id) || quizzes[0] || null;
  }, [course, activeLesson]);

  useEffect(() => {
    if (user && activeLesson) {
      trackInteraction(id, 'start_lesson', { lessonId: activeLesson.id });
    }
  }, [user, id, activeLesson?.id]);

  const sendProgress = async (seconds: number, forceComplete = false) => {
    if (!user || !activeLesson) return;
    const res = await apiFetch<{
      progress: { completed: boolean; secondsWatched: number };
      courseCompleted: boolean;
      certificate: any;
    }>('/progress', {
      method: 'POST',
      body: JSON.stringify({
        courseId: id,
        lessonId: activeLesson.id,
        secondsWatched: Math.floor(seconds),
        forceComplete,
      }),
    });

    setProgressMap((prev) => ({
      ...prev,
      [activeLesson.id]: {
        completed: res.progress.completed,
        secondsWatched: res.progress.secondsWatched,
      },
    }));

    if (res.certificate) {
      setCertificate(res.certificate);
    }

    // Open quiz modal automatically when lesson finishes and a quiz exists
    if (res.progress.completed && activeQuiz && forceComplete) {
      setQuizModalOpen(true);
    }
  };

  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid || !activeLesson) return;
    const sec = Math.floor(vid.currentTime);
    if (sec - lastReportedRef.current >= 5) {
      lastReportedRef.current = sec;
      sendProgress(sec).catch(() => {});
    }
  };

  const handleMarkNinetyPct = async () => {
    if (!activeLesson) return;
    const targetSec = Math.ceil(activeLesson.durationS * 0.92);
    await sendProgress(targetSec, true);
  };

  const handleQuizSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuiz) return;
    const items = activeQuiz.items || [];
    const answers = items.map((_: any, idx: number) => selectedAnswers[idx] ?? -1);
    const res = await apiFetch('/quizzes/' + activeQuiz.id + '/submit', {
      method: 'POST',
      body: JSON.stringify({ answers }),
    });
    setQuizResult(res);
    if (res.certificate) {
      setCertificate(res.certificate);
    }
  };

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12 text-center space-y-4">
        <h1 className="text-xl font-bold">Sign in to access lessons</h1>
        <Link href="/login" className="inline-block bg-indigo-600 text-white px-5 py-2.5 rounded-xl text-sm font-semibold">
          Go to Sign In
        </Link>
      </div>
    );
  }

  if (!course) {
    return <div className="max-w-6xl mx-auto px-4 py-10 text-sm text-slate-500">Loading course player...</div>;
  }

  const lessons = course.lessons || [];
  const completedCount = lessons.filter((l: any) => progressMap[l.id]?.completed).length;

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href={`/courses/${id}`} className="text-xs font-semibold text-indigo-600 hover:underline">
            ← Back to course overview
          </Link>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 mt-1">{course.title}</h1>
        </div>
        <div className="text-sm font-medium text-slate-700 bg-white border border-slate-200 px-4 py-2 rounded-xl">
          Progress: <span className="font-bold text-indigo-600">{completedCount}</span> / {lessons.length} lessons completed
        </div>
      </div>

      {/* Certificate Banner */}
      {certificate && (
        <div
          data-testid="certificate-banner"
          className="bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <Award className="w-8 h-8 shrink-0" />
            <div>
              <h2 className="font-bold text-lg">Course Completed — Certificate Earned!</h2>
              <p className="text-emerald-100 text-xs">
                Verification Code: <span className="font-mono font-semibold">{certificate.code}</span>
              </p>
            </div>
          </div>
          <Link
            href="/profile"
            className="bg-white text-emerald-700 font-semibold text-xs px-4 py-2 rounded-lg"
          >
            View in Profile
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Player */}
        <div className="lg:col-span-2 space-y-4">
          {activeLesson && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              {activeLesson.videoUrl && (
                <video
                  ref={videoRef}
                  key={activeLesson.id}
                  controls
                  onTimeUpdate={handleTimeUpdate}
                  className="w-full aspect-video bg-black"
                  src={activeLesson.videoUrl}
                />
              )}

              <div className="p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{activeLesson.title}</h2>
                    <p className="text-xs text-slate-500">
                      Duration: {activeLesson.durationS}s • Auto-completes at 90% view (
                      {Math.ceil(activeLesson.durationS * 0.9)}s)
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={handleMarkNinetyPct}
                      data-testid="complete-lesson-btn"
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-lg ${
                        progressMap[activeLesson.id]?.completed
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {progressMap[activeLesson.id]?.completed
                        ? 'Lesson Completed (90%+)'
                        : 'Mark 90% Watched & Complete'}
                    </button>

                    {activeQuiz && (
                      <button
                        onClick={() => {
                          setQuizResult(null);
                          setQuizModalOpen(true);
                        }}
                        data-testid="open-quiz-btn"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white"
                      >
                        <HelpCircle className="w-4 h-4" />
                        Take Quiz
                      </button>
                    )}
                  </div>
                </div>

                <div className="prose prose-sm max-w-none bg-slate-50 rounded-xl p-4 text-slate-700 whitespace-pre-wrap text-sm">
                  {activeLesson.contentMd}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Lesson Sidebar */}
        <aside className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 h-fit">
          <h3 className="font-bold text-sm text-slate-900">Lessons</h3>
          <div className="space-y-2">
            {lessons.map((l: any, idx: number) => {
              const done = progressMap[l.id]?.completed;
              const isCurrent = l.id === activeLesson?.id;
              return (
                <button
                  key={l.id}
                  onClick={() => setActiveLessonId(l.id)}
                  className={`w-full text-left p-3 rounded-xl border text-sm flex items-center justify-between gap-2 transition-colors ${
                    isCurrent
                      ? 'border-indigo-400 bg-indigo-50/70'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Play className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <div>
                      <div className="font-medium text-slate-900 text-xs">
                        {idx + 1}. {l.title}
                      </div>
                      <div className="text-[11px] text-slate-500">{l.durationS}s</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      </div>

      {/* Quiz Modal */}
      {quizModalOpen && activeQuiz && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">{activeQuiz.title}</h3>
              <button
                onClick={() => setQuizModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
                aria-label="Close quiz modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Pass threshold: {activeQuiz.passPct}%
            </p>

            <form onSubmit={handleQuizSubmit} className="space-y-4">
              {(activeQuiz.items || []).map((item: any, qIdx: number) => (
                <div key={qIdx} className="space-y-2 border-b border-slate-100 pb-3">
                  <p className="font-semibold text-sm text-slate-800">
                    {qIdx + 1}. {item.q}
                  </p>
                  <div className="space-y-1.5">
                    {(item.options || []).map((opt: string, optIdx: number) => (
                      <label
                        key={optIdx}
                        className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer hover:bg-slate-50 p-1.5 rounded-lg"
                      >
                        <input
                          type="radio"
                          name={`q-${qIdx}`}
                          checked={selectedAnswers[qIdx] === optIdx}
                          onChange={() =>
                            setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                          }
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}

              {quizResult && (
                <div
                  data-testid="quiz-result"
                  className={`p-3 rounded-xl text-sm font-medium ${
                    quizResult.passed
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  Score: {quizResult.scorePct}% ({quizResult.correct}/{quizResult.total}) —{' '}
                  {quizResult.passed ? 'Passed!' : 'Try again to reach the pass threshold.'}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuizModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Close
                </button>
                <button
                  type="submit"
                  data-testid="submit-quiz-btn"
                  className="px-4 py-2 text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"
                >
                  Submit Answers
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
