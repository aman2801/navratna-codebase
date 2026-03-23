import { NavLink, useNavigate } from "react-router";
import {
  LayoutDashboard,
  Store,
  Eye,
  ClipboardList,
  ShoppingCart,
  Users,
  CalendarCheck,
  UserCog,
  Settings,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { useAuth } from "./AuthContext";
import svgPaths from "../../imports/svg-wng350ranm";

const ALL_NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, adminOnly: false },
  { to: "/salons", label: "Salons", icon: Store, adminOnly: false },
  { to: "/visits", label: "Visits", icon: Eye, adminOnly: false },
  { to: "/assignments", label: "Assignments", icon: ClipboardList, adminOnly: false },
  { to: "/orders", label: "Orders", icon: ShoppingCart, adminOnly: false },
  { to: "/promoters", label: "Promoters", icon: Users, adminOnly: false },
  { to: "/attendance", label: "Attendance", icon: CalendarCheck, adminOnly: false },
  { to: "/promoter-admins", label: "Promoter Admins", icon: UserCog, adminOnly: true },
  { to: "/settings", label: "Settings", icon: Settings, adminOnly: true },
];

function FireIconSmall() {
  return (
    <svg className="size-5" fill="none" viewBox="0 0 27.9942 27.9942">
      <path
        d={svgPaths.p17221680}
        stroke="white"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.33285"
      />
      <path
        d={svgPaths.p3eef5600}
        stroke="white"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.33285"
      />
    </svg>
  );
}

interface SidebarProps {
  mobileOpen: boolean;
  setMobileOpen: (v: boolean) => void;
}

export default function Sidebar({ mobileOpen, setMobileOpen }: SidebarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isManager = user?.role === "manager";
  const navItems = isManager ? ALL_NAV_ITEMS.filter((i) => !i.adminOnly) : ALL_NAV_ITEMS;

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <>
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/30 z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed top-0 left-0 h-full bg-white border-r border-[#f0f0f0] z-50 flex flex-col w-[180px] font-['DM_Sans',sans-serif]
          ${mobileOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0
        `}
      >
        {/* Header */}
        <div className="flex items-center gap-2.5 px-4 py-5 shrink-0">
          <div className="bg-[#e91e63] rounded-[10px] size-8 flex items-center justify-center shrink-0">
            <FireIconSmall />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[14px] text-[#212121] tracking-[-0.2px]">
              Navratna
            </span>
            <span className="text-[11px] text-[#9e9e9e] tracking-[-0.1px]">
              Admin Panel
            </span>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden ml-auto text-[#9e9e9e] hover:text-[#616161] cursor-pointer"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-2 px-2.5 overflow-y-auto">
          <div className="flex flex-col gap-0.5">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2 rounded-[8px] transition-colors group relative ${
                    isActive
                      ? "bg-[#e91e63] text-white"
                      : "text-[#757575] hover:bg-[#fafafa] hover:text-[#424242]"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <item.icon
                      className={`size-[18px] shrink-0 ${
                        isActive ? "text-white" : "text-[#9e9e9e] group-hover:text-[#616161]"
                      }`}
                    />
                    <span className="text-[13px] tracking-[-0.1px] truncate">
                      {item.label}
                    </span>
                    {isActive && (
                      <span className="absolute right-2 size-[6px] bg-[#ff6090] rounded-full" />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>

        {/* Footer */}
        <div className="border-t border-[#f5f5f5] p-3 shrink-0">
          {/* User info */}
          {user && (
            <div className="flex items-center gap-2.5 px-1 py-2 mb-1">
              <div className="size-8 rounded-full bg-[#26a69a] flex items-center justify-center text-white text-[12px] shrink-0">
                {user.initials || user.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[12px] text-[#424242] truncate">{user.name}</span>
                <span className="text-[10px] text-[#bdbdbd] truncate">{user.email}</span>
              </div>
            </div>
          )}

          {/* Sign Out */}
          <button
            onClick={handleLogout}
            className="flex items-center gap-2.5 w-full px-3 py-2 rounded-[8px] text-[#757575] hover:bg-red-50 hover:text-red-500 transition-colors cursor-pointer"
          >
            <LogOut className="size-[16px]" />
            <span className="text-[12px] tracking-[-0.1px]">Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile header bar */}
      <div className="fixed top-0 left-0 right-0 h-14 bg-white border-b border-[#f0f0f0] flex items-center px-4 z-30 lg:hidden">
        <button
          onClick={() => setMobileOpen(true)}
          className="text-[#616161] hover:text-[#212121] cursor-pointer"
        >
          <Menu className="size-6" />
        </button>
        <div className="flex items-center gap-2 ml-3">
          <div className="bg-[#e91e63] rounded-[8px] size-7 flex items-center justify-center">
            <svg className="size-4" fill="none" viewBox="0 0 27.9942 27.9942">
              <path
                d={svgPaths.p17221680}
                stroke="white"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.33285"
              />
            </svg>
          </div>
          <span className="text-[14px] text-[#212121]">Navratna</span>
        </div>
      </div>
    </>
  );
}