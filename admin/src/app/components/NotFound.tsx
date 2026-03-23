import { useNavigate } from "react-router";

export default function NotFound() {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <p className="text-[60px] text-[#e91e63] tracking-[-2px] mb-2">404</p>
      <h2 className="text-[18px] text-[#212121] tracking-[-0.3px] mb-1">Page not found</h2>
      <p className="text-[13px] text-[#9e9e9e] mb-6">The page you're looking for doesn't exist.</p>
      <button
        onClick={() => navigate("/")}
        className="bg-[#e91e63] hover:bg-[#d81b60] text-white px-5 py-2.5 rounded-[8px] text-[13px] cursor-pointer transition-colors shadow-[0_2px_8px_rgba(233,30,99,0.2)]"
      >
        Go to Dashboard
      </button>
    </div>
  );
}
