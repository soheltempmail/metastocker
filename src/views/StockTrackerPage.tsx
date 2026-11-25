
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Briefcase,
  DollarSign,
  TrendingUp,
  Calendar,
  Check,
  X,
  Sparkles,
  Folder,
} from "lucide-react";

export default function StockTrackerPage() {
  const [agencies] = useState([
    {
      id: "1",
      name: "Adobe Stock",
      status: "active",
      submissions: 128,
      approvals: 104,
      pending: 12,
      revenue: 3420,
      minResolution: "4 MP",
      maxFileSize: "45 MB",
      format: "JPEG / SVG / EPS",
      needsEps10: false,
    },
    {
      id: "2",
      name: "Shutterstock",
      status: "warning",
      submissions: 243,
      approvals: 188,
      pending: 28,
      revenue: 5870,
      minResolution: "4 MP",
      maxFileSize: "50 MB",
      format: "JPEG / EPS 10",
      needsEps10: true,
    },
    {
      id: "3",
      name: "Freepik",
      status: "active",
      submissions: 95,
      approvals: 84,
      pending: 6,
      revenue: 1980,
      minResolution: "5 MP",
      maxFileSize: "80 MB",
      format: "JPEG + EPS bundle",
      needsEps10: true,
    },
    {
      id: "4",
      name: "Getty Images / iStock",
      status: "active",
      submissions: 62,
      approvals: 49,
      pending: 8,
      revenue: 4120,
      minResolution: "6 MP",
      maxFileSize: "50 MB",
      format: "JPEG RGB only",
      needsEps10: false,
    },
    {
      id: "5",
      name: "Vecteezy",
      status: "active",
      submissions: 80,
      approvals: 72,
      pending: 4,
      revenue: 890,
      minResolution: "4 MP",
      maxFileSize: "30 MB",
      format: "EPS 10 / SVG",
      needsEps10: true,
    },
  ]);

  const totalSubmissions = agencies.reduce((sum, a) => sum + a.submissions, 0);
  const totalApprovals = agencies.reduce((sum, a) => sum + a.approvals, 0);
  const totalRevenue = agencies.reduce((sum, a) => sum + a.revenue, 0);
  const totalPending = agencies.reduce((sum, a) => sum + a.pending, 0);
  const overallApprovalRate = totalSubmissions > 0 ? ((totalApprovals / totalSubmissions) * 100).toFixed(1) : "0";

  const seasons = [
    {
      id: "1",
      name: "Valentine's Day",
      month: "February",
      leadTime: "2 months ahead",
      tagColor: "border-pink-500/30 text-pink-600 dark:text-pink-400 bg-pink-500/10",
      recommendations: ["Romance & couples", "Gift boxes & ribbons", "Floral bouquets"],
    },
    {
      id: "2",
      name: "Spring & Easter",
      month: "March - April",
      leadTime: "2-3 months ahead",
      tagColor: "border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10",
      recommendations: ["Nature blossoming", "Easter eggs & rabbits", "Family garden picnics"],
    },
    {
      id: "3",
      name: "Back to School",
      month: "August - September",
      leadTime: "2 months ahead",
      tagColor: "border-blue-500/30 text-blue-600 dark:text-blue-400 bg-blue-500/10",
      recommendations: ["Classroom & stationery", "Student graduation", "Campus technology"],
    },
    {
      id: "4",
      name: "Q4 Holidays & Christmas",
      month: "October - December",
      leadTime: "3 months ahead",
      tagColor: "border-amber-500/30 text-amber-600 dark:text-amber-400 bg-amber-500/10",
      recommendations: ["Christmas festive trees", "Holiday sparkles & gold", "New Year fireworks"],
    },
  ];

  return (
    <div className="min-h-0 flex-1 bg-gray-50/50 p-4 md:p-6 dark:bg-gray-950 overflow-y-auto">
      <div className="max-w-7xl mx-auto mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
          <TrendingUp className="h-6 w-6 text-emerald-400" />
          Stock Contributor Tracker
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Monitor your agency portfolio submissions, acceptance rates, and seasonal upload timelines.
        </p>
      </div>

      <div className="max-w-7xl mx-auto space-y-6">
        {/* Metric Overview Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-xs dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
              <span>Total Uploads</span>
              <Briefcase className="h-4 w-4 text-indigo-500" />
            </div>
            <div className="text-2xl font-extrabold text-gray-900 dark:text-white">{totalSubmissions}</div>
            <p className="mt-1 text-[11px] text-gray-400">Across 5 major agencies</p>
          </div>

          <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-xs dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
              <span>Approval Rate</span>
              <span className="font-bold text-xs text-emerald-500">%</span>
            </div>
            <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {overallApprovalRate}%
            </div>
            <p className="mt-1 text-[11px] text-gray-400">{totalApprovals} total approved</p>
          </div>

          <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-xs dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
              <span>Est. Revenue</span>
              <DollarSign className="h-4 w-4 text-green-500" />
            </div>
            <div className="text-2xl font-extrabold text-gray-900 dark:text-white">
              ${totalRevenue.toLocaleString()}
            </div>
            <p className="mt-1 text-[11px] text-gray-400">Total estimated earnings</p>
          </div>

          <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-xs dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
              <span>Pending Review</span>
              <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
            </div>
            <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400">{totalPending}</div>
            <p className="mt-1 text-[11px] text-gray-400">In agency queues</p>
          </div>
        </div>

        {/* Agency Status Cards */}
        <div>
          <h2 className="text-base font-bold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-indigo-500" />
            Agency Status & Requirements Checklist
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {agencies.map((agency) => (
              <div
                key={agency.id}
                className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-xs dark:border-gray-800 dark:bg-gray-900 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-bold text-gray-900 dark:text-white">{agency.name}</h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        agency.status === "active"
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                          : "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30"
                      }`}
                    >
                      {agency.status === "active" ? "Active Uploads" : "Review Notice"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs mb-3 pb-3 border-b border-gray-100 dark:border-gray-800">
                    <div>
                      <span className="text-gray-400 text-[10px]">Min Resolution</span>
                      <p className="font-semibold text-gray-800 dark:text-gray-200">{agency.minResolution}</p>
                    </div>
                    <div>
                      <span className="text-gray-400 text-[10px]">Max File Size</span>
                      <p className="font-semibold text-gray-800 dark:text-gray-200">{agency.maxFileSize}</p>
                    </div>
                    <div>
                      <span className="text-gray-400 text-[10px]">Formats</span>
                      <p className="font-semibold text-gray-800 dark:text-gray-200">{agency.format}</p>
                    </div>
                    <div>
                      <span className="text-gray-400 text-[10px]">Requires EPS 10</span>
                      <p className="font-semibold flex items-center gap-1">
                        {agency.needsEps10 ? (
                          <span className="text-amber-600 dark:text-amber-400 flex items-center gap-0.5">
                            <Check className="h-3 w-3" /> Yes
                          </span>
                        ) : (
                          <span className="text-gray-500 flex items-center gap-0.5">
                            <X className="h-3 w-3" /> No
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="text-xs text-gray-500 dark:text-gray-400 flex items-center justify-between">
                  <span>{agency.submissions} assets ({agency.approvals} approved)</span>
                  <span className="font-bold text-gray-900 dark:text-white">${agency.revenue}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Seasonal Ingestion Calendar Planner */}
        <div className="rounded-2xl border border-gray-200/80 bg-white p-6 shadow-xs dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <Calendar className="h-4 w-4 text-indigo-500" />
                Seasonal Stock Upload Planner
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Agency review algorithms prioritize holiday and seasonal content uploaded 2–3 months in advance.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {seasons.map((season) => (
              <div
                key={season.id}
                className="rounded-xl border border-gray-200/60 p-4 bg-gray-50/50 dark:border-gray-800 dark:bg-gray-800/40"
              >
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h3 className="font-bold text-sm text-gray-900 dark:text-white">{season.name}</h3>
                    <span className="text-[11px] text-gray-400">{season.month}</span>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${season.tagColor}`}>
                    {season.leadTime}
                  </span>
                </div>

                <ul className="mt-3 space-y-1 text-xs text-gray-600 dark:text-gray-400">
                  {season.recommendations.map((rec) => (
                    <li key={rec} className="flex items-center gap-1.5">
                      <Check className="h-3 w-3 text-emerald-500 shrink-0" />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Links */}
        <div className="rounded-2xl border border-gray-200/80 bg-white p-5 dark:border-gray-800 dark:bg-gray-900 flex items-center justify-between">
          <div className="text-sm text-gray-600 dark:text-gray-400">
            Ready to generate titles and tags for your next stock batch?
          </div>
          <div className="flex gap-2">
            <Link
              to="/generator"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/40"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Launch Generator
            </Link>
            <Link
              to="/albums"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-purple-600 hover:bg-purple-50 dark:text-purple-400 dark:hover:bg-purple-950/40"
            >
              <Folder className="h-3.5 w-3.5" />
              Manage Albums
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
