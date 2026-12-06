'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Award, Bookmark, BookOpen, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../components/AuthContext';
import { CourseCard } from '../../components/CourseCard';
import { apiFetch } from '../../lib/api';

export default function ProfilePage() {
  const { user, loading } = useAuth();
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [certificates, setCertificates] = useState<any[]>([]);
  const [wishlists, setWishlists] = useState<any[]>([]);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      apiFetch<any[]>('/enrollments/my').catch(() => []),
      apiFetch<any[]>('/enrollments/certificates/my').catch(() => []),
      apiFetch<any[]>('/wishlists/my').catch(() => []),
    ]).then(([enr, certs, wish]) => {
      setEnrollments(enr);
      setCertificates(certs);
      setWishlists(wish);
    });
  }, [user]);

  if (loading) return <div className="max-w-6xl mx-auto px-4 py-10 text-sm text-slate-500">Loading...</div>;

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">Your Learning Profile</h1>
        <p className="text-sm text-slate-500">Sign in to view your enrolled courses, progress, and certificates.</p>
        <Link href="/login" className="inline-block bg-indigo-600 text-white text-sm font-semibold px-5 py-2.5 rounded-xl">
          Sign In
        </Link>
      </div>
    );
  }

  const learnedSkills = Array.from(
    new Set(
      enrollments
        .filter((e) => e.status === 'COMPLETED')
        .flatMap((e) => e.course?.skills || []),
    ),
  );

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{user.name || user.email}</h1>
          <p className="text-sm text-slate-500">
            {user.email} • Role: <span className="font-semibold text-indigo-600">{user.role}</span>
          </p>
        </div>
        <div className="flex gap-4 text-center">
          <div className="bg-slate-50 px-4 py-2 rounded-xl">
            <div className="text-lg font-bold text-slate-900">{enrollments.length}</div>
            <div className="text-xs text-slate-500">Enrolled</div>
          </div>
          <div className="bg-emerald-50 px-4 py-2 rounded-xl">
            <div className="text-lg font-bold text-emerald-700">{certificates.length}</div>
            <div className="text-xs text-emerald-600">Certificates</div>
          </div>
        </div>
      </div>

      {/* Certificates */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <Award className="w-5 h-5 text-emerald-600" />
          Earned Certificates
        </h2>
        {certificates.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-5 text-sm text-slate-500">
            Complete all lessons and pass the course quiz to earn your first certificate.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {certificates.map((cert) => (
              <div
                key={cert.id}
                className="bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200 rounded-xl p-5 space-y-2"
              >
                <div className="text-xs font-semibold text-emerald-700 uppercase tracking-wider">
                  Certificate of Completion
                </div>
                <div className="font-bold text-slate-900">{cert.course?.title || cert.courseId}</div>
                <div className="text-xs text-slate-600 font-mono">Code: {cert.code}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Enrolled Courses */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-indigo-600" />
          My Enrollments
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {enrollments.map((e) => {
            const totalLessons = e.course?.lessons?.length || 0;
            const doneLessons = (e.progress || []).filter((p: any) => p.completed).length;
            return (
              <Link
                key={e.id}
                href={`/courses/${e.courseId}/learn`}
                className="bg-white border border-slate-200 rounded-xl p-4 hover:border-indigo-300 flex items-center justify-between gap-4"
              >
                <div>
                  <div className="font-semibold text-slate-900 text-sm">{e.course?.title || e.courseId}</div>
                  <div className="text-xs text-slate-500 mt-1">
                    {doneLessons}/{totalLessons} lessons completed
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${
                    e.status === 'COMPLETED'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-indigo-50 text-indigo-700'
                  }`}
                >
                  {e.status === 'COMPLETED' && <CheckCircle2 className="w-3.5 h-3.5" />}
                  {e.status}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Learned Skills */}
      {learnedSkills.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900">Verified Skills</h2>
          <div className="flex flex-wrap gap-2">
            {learnedSkills.map((s) => (
              <span key={s} className="bg-indigo-50 text-indigo-700 text-xs font-semibold px-3 py-1 rounded-full">
                {s}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Wishlist */}
      {wishlists.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Bookmark className="w-5 h-5 text-amber-500" />
            Saved Wishlist
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            {wishlists.map((w) =>
              w.course ? (
                <CourseCard
                  key={w.id}
                  course={{
                    ...w.course,
                    skills: (w.course.skills || []).map((s: any) =>
                      typeof s === 'string' ? s : s.name,
                    ),
                  }}
                />
              ) : null,
            )}
          </div>
        </section>
      )}
    </div>
  );
}
