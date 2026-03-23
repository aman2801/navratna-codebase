import { useState } from "react";
import { useNavigate, Navigate } from "react-router";
import { Eye, EyeOff, Lock } from "lucide-react";
import svgPaths from "../../imports/svg-wng350ranm";
import { useAuth } from "./AuthContext";

function FireIcon() {
  return (
    <svg className="size-7" fill="none" viewBox="0 0 27.9942 27.9942">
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

export default function AdminLoginPage() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [isLoading, setIsLoading] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const validate = () => {
    const newErrors: { email?: string; password?: string } = {};
    if (!email) newErrors.email = "Employee ID is required";
    if (!password) newErrors.password = "Password is required";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setIsLoading(true);
    try {
      await login(email, password);
      navigate("/");
    } catch (err: any) {
      const message = err?.response?.data?.error ?? "Invalid credentials";
      setErrors({ email: message });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center font-['DM_Sans',sans-serif] relative overflow-hidden"
      style={{ background: "#f8f8f8" }}
    >
      {/* Decorative gradient circles */}
      <div
        className="absolute top-[-80px] right-[-80px] w-[300px] h-[300px] rounded-full opacity-15"
        style={{ background: "radial-gradient(circle, #e91e63 0%, transparent 70%)" }}
      />
      <div
        className="absolute bottom-[-100px] left-[-100px] w-[350px] h-[350px] rounded-full opacity-10"
        style={{ background: "radial-gradient(circle, #e91e63 0%, transparent 70%)" }}
      />
      <div
        className="absolute top-[40%] right-[15%] w-[150px] h-[150px] rounded-full opacity-8"
        style={{ background: "radial-gradient(circle, #e0e0e0 0%, transparent 70%)" }}
      />

      {/* Login Card */}
      <div className="bg-white rounded-[16px] shadow-[0_2px_20px_rgba(0,0,0,0.06)] p-8 w-[420px] max-w-[90vw] relative z-10">
        {/* Logo */}
        <div className="flex flex-col items-center mb-6">
          <div className="bg-[#e91e63] rounded-[14px] size-12 flex items-center justify-center mb-3">
            <FireIcon />
          </div>
          <h1 className="text-[22px] text-[#212121] tracking-[-0.5px]">Admin Portal</h1>
          <p className="text-[14px] text-[#9e9e9e] mt-0.5">Navratna Herbal Oil Cool</p>
        </div>

        <form onSubmit={handleSubmit}>
          {/* Employee ID */}
          <div className="mb-4">
            <label className="text-[13px] text-[#424242] mb-1.5 block">Employee ID</label>
            <input
              type="text"
              placeholder="e.g. ADMIN001"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setErrors(prev => ({ ...prev, email: undefined })); }}
              className={`w-full border rounded-[8px] px-3.5 py-2.5 text-[14px] text-[#212121] placeholder:text-[#bdbdbd] outline-none transition-colors ${
                errors.email ? "border-[#e91e63] bg-white" : "border-[#e0e0e0] bg-white focus:border-[#e91e63]"
              }`}
            />
            {errors.email && (
              <p className="text-[12px] text-[#e91e63] mt-1">{errors.email}</p>
            )}
          </div>

          {/* Password */}
          <div className="mb-5">
            <label className="text-[13px] text-[#424242] mb-1.5 block">Password</label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                placeholder="Enter password"
                value={password}
                onChange={(e) => { setPassword(e.target.value); setErrors(prev => ({ ...prev, password: undefined })); }}
                className={`w-full border rounded-[8px] px-3.5 py-2.5 pr-10 text-[14px] text-[#212121] placeholder:text-[#bdbdbd] outline-none transition-colors ${
                  errors.password ? "border-[#e91e63] bg-white" : "border-[#e0e0e0] bg-white focus:border-[#e91e63]"
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#bdbdbd] hover:text-[#757575] cursor-pointer"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {errors.password && (
              <p className="text-[12px] text-[#e91e63] mt-1">{errors.password}</p>
            )}
          </div>

          {/* Sign In Button */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-[#e91e63] hover:bg-[#d81b60] disabled:opacity-70 text-white py-3 rounded-[10px] text-[14px] flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-[0_2px_10px_rgba(233,30,99,0.3)]"
          >
            <Lock className="size-4" />
            {isLoading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <p className="text-[12px] text-[#bdbdbd] text-center mt-5">
          Contact IT support for access issues
        </p>
      </div>
    </div>
  );
}