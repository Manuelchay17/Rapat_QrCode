
"use client";

import React, { useState } from "react";
import Sidebar from "@/app/src/components/sidebar";
import Topbar from "@/app/src/components/Topbar";
import { Menu, X } from "lucide-react";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  return (
    <div className="fixed inset-0 h-screen w-screen bg-slate-900 text-slate-100 overflow-hidden">

      {/* OVERLAY MOBILE */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* SIDEBAR */}
      <aside
        className={`
          fixed top-0 bottom-0 left-0 z-[70]
          w-64 h-screen bg-slate-950
          overflow-y-auto overflow-x-hidden
          overscroll-contain
          transition-transform duration-300 ease-in-out
          lg:translate-x-0
          ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"}
        `}
      >
        <button
          className="lg:hidden absolute right-4 top-4 z-10 p-2 text-slate-400"
          onClick={() => setIsSidebarOpen(false)}
        >
          <X size={24} />
        </button>

        <Sidebar onClose={() => setIsSidebarOpen(false)} />
      </aside>

      {/* TOPBAR FIXED */}
      <header
        className="
          fixed top-0 right-0 left-0 lg:left-64
          h-16 md:h-20
          z-50
          flex items-center
          bg-[#0f172a]
          border-b border-slate-800
        "
      >
        {/* MENU MOBILE */}
        <button
          onClick={() => setIsSidebarOpen(true)}
          className="p-2 ml-4 mr-2 bg-slate-800 rounded-lg lg:hidden text-slate-300"
        >
          <Menu size={20} />
        </button>

        {/* TOPBAR CONTENT */}
        <div className="flex-1 h-full min-w-0">
          <Topbar />
        </div>
      </header>

      {/* AREA KONTEN */}
      <div
        className="
          fixed
          top-16 md:top-20
          bottom-0
          right-0
          left-0 lg:left-64
          overflow-hidden
          bg-slate-900
        "
      >
        <main className="h-full min-h-0 flex flex-col overflow-hidden p-4 sm:p-6 lg:p-10">
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {children}
          </div>
        </main>
      </div>

    </div>
  );
}
