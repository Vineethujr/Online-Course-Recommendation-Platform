'use client';

import { useEffect, useState } from 'react';
import { BarChart3, PlusCircle, RefreshCw } from 'lucide-react';
import { useAuth } from '../../components/AuthContext';
import { apiFetch } from '../../lib/api';

export default function AdminPage() {
  const { user } = useAuth();
  const [analytics, setAnalytics] = useState<any>(null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [desc, setDesc] = useState('');
  const [level, setLevel] = useState('BEGINNER');
  const [skillsText, setSkillsText] = useState('Python, FastAPI');
  const [statusMsg, setStatusMsg] = useState('');

  const loadAnalytics = () => {
    apiFetch('/analytics/overview')
      .then(setAnalytics)
      .catch(() => {});
  };

  useEffect(() => {
    if (user && (user.role === 'ADMIN' || user.role === 'INSTRUCTOR')) {
      loadAnalytics();
    }
  }, [user]);

  if (!user || (user.role !== 'ADMIN' && user.role !== 'INSTRUCTOR')) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12 text-center text-sm text-slate-600">
        Instructor or Admin access required. Sign in with the demo Instructor or Admin account on the Sign In page.
      </div>
    );
  }

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    const skills = skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const created = await apiFetch('/courses', {
      method: 'POST',
      body: JSON.stringify({ title, subtitle, desc, level, skills, tags: skills.map((s) => s.toLowerCase()) }),
    });
    setTitle('');
    setSubtitle('');
    setDesc('');
    setStatusMsg(`Created course "${created.title}" and synced to search index.`);
    loadAnalytics();
  };

  const handleSyncReco = async () => {
    const res = await apiFetch('/reco/sync', { method: 'POST' });
    setStatusMsg(`Recommender sync completed: ${JSON.stringify(res)}`);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Instructor & Admin Studio</h1>
          <p className="text-sm text-slate-500">Platform funnel metrics, course authoring, and ML pipeline sync</p>
        </div>
        <button
          onClick={handleSyncReco}
          className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2 rounded-xl"
        >
          <RefreshCw className="w-4 h-4" />
          Sync Recommender Now
        </button>
      </div>

      {statusMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm px-4 py-3 rounded-xl">
          {statusMsg}
        </div>
      )}

      {/* Analytics */}
      {analytics && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-indigo-600" />
            Platform Funnel & Engagement Metrics
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Course CTR', val: `${analytics.metrics.courseCtrPct}%` },
              { label: 'Enroll Conversion', val: `${analytics.metrics.enrollConversionPct}%` },
              { label: 'Lesson Completion', val: `${analytics.metrics.lessonCompletionPct}%` },
              { label: 'Quiz Pass Rate', val: `${analytics.metrics.quizPassRatePct}%` },
              { label: 'Reco CTR', val: `${analytics.metrics.recoCtrPct}%` },
              { label: 'Total Enrollments', val: analytics.totals.enrollments },
            ].map((k) => (
              <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">{k.label}</div>
                <div className="text-xl font-bold text-slate-900 mt-1">{k.val}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Create Course */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <PlusCircle className="w-5 h-5 text-indigo-600" />
          Publish New Course
        </h2>

        <form onSubmit={handleCreateCourse} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Course Title</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Production MLOps with Docker"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Subtitle</label>
            <input
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="CI/CD, model registries & monitoring"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Level</label>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            >
              <option value="BEGINNER">BEGINNER</option>
              <option value="INTERMEDIATE">INTERMEDIATE</option>
              <option value="ADVANCED">ADVANCED</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Skills (comma separated)</label>
            <input
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              required
              rows={3}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Detailed course overview..."
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-5 py-2.5 rounded-xl"
            >
              Create Course & Index
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
