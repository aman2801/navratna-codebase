import { createBrowserRouter } from "react-router";
import AuthLayout from "./components/AuthLayout";
import Layout from "./components/Layout";
import AdminLoginPage from "./components/AdminLoginPage";
import DashboardPage from "./components/DashboardPage";
import SalonsPage from "./components/SalonsPage";
import VisitsPage from "./components/VisitsPage";
import VisitDetailPage from "./components/VisitDetailPage";
import AssignmentsPage from "./components/AssignmentsPage";
import OrdersPage from "./components/OrdersPage";
import PromotersPage from "./components/PromotersPage";
import AttendancePage from "./components/AttendancePage";
import PromoterAdminsPage from "./components/PromoterAdminsPage";
import SettingsPage from "./components/SettingsPage";
import AdminOnlyRoute from "./components/AdminOnlyRoute";
import NotFound from "./components/NotFound";
import { createElement } from "react";

export const router = createBrowserRouter([
  {
    Component: AuthLayout,
    children: [
      {
        path: "/login",
        Component: AdminLoginPage,
      },
      {
        path: "/",
        Component: Layout,
        children: [
          { index: true, Component: DashboardPage },
          { path: "salons", Component: SalonsPage },
          { path: "visits", Component: VisitsPage },
          { path: "visits/:id", Component: VisitDetailPage },
          { path: "assignments", Component: AssignmentsPage },
          { path: "orders", Component: OrdersPage },
          { path: "promoters", Component: PromotersPage },
          { path: "attendance", Component: AttendancePage },
          { path: "promoter-admins", element: createElement(AdminOnlyRoute, null, createElement(PromoterAdminsPage)) },
          { path: "settings", element: createElement(AdminOnlyRoute, null, createElement(SettingsPage)) },
          { path: "*", Component: NotFound },
        ],
      },
    ],
  },
]);