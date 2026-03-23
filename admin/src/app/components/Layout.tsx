import { useState } from "react";
import { Outlet, Navigate } from "react-router";
import { Search, Bell } from "lucide-react";
import Sidebar from "./Sidebar";
import { useAuth } from "./AuthContext";

export default function Layout() {
  const { isAuthenticated, initializing, user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (initializing) {
    return (
      <div className="min-h-screen bg-[#fafafa] flex items-center justify-center">
        <div className="size-6 border-2 border-[#e91e63] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-screen bg-[#fafafa] font-['DM_Sans',sans-serif]">
      <Sidebar mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />
      <main className="transition-all duration-300 pt-14 lg:pt-0 lg:ml-[180px]">
        {/* Top Header Bar */}
        <div className="hidden lg:flex items-center justify-between px-6 py-3 bg-[#fafafa]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#bdbdbd]" />
            <input
              type="text"
              placeholder="Search visits, promoters..."
              className="bg-white border border-[#eee] rounded-[10px] pl-10 pr-4 py-2 text-[13px] text-[#424242] placeholder:text-[#bdbdbd] outline-none focus:border-[#e91e63] w-[260px] transition-colors"
            />
          </div>
          <div className="flex items-center gap-4">
            <button className="relative text-[#757575] hover:text-[#424242]">
              <Bell className="size-5" />
              <span className="absolute -top-1 -right-1 size-2.5 bg-[#e91e63] rounded-full" />
            </button>
            <div className="flex items-center gap-2">
              <div className="size-8 rounded-full bg-[#e91e63] flex items-center justify-center text-white text-[12px]">
                {user?.initials || "?"}
              </div>
              <span className="text-[13px] text-[#424242]">{user?.name || "Admin"}</span>
              <svg className="size-3 text-[#9e9e9e]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>
        </div>

        <div className="p-4 md:p-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}