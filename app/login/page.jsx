"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import ThemeToggle from "@/components/ThemeToggle";

export default function LoginPage() {
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isEmailLoading, setIsEmailLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  const [agreed, setAgreed] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!agreed) {
      setError("You must agree to the Terms of Use and Privacy Policy.");
      setIsEmailLoading(false);
      return;
    }
    setIsEmailLoading(true);

    try {
      // Use NextAuth credentials sign-in (no UI change)
      const res = await signIn("credentials", {
        redirect: false,
        email: formData.email,
        password: formData.password,
      });
      if (!res) {
        setError("Something went wrong");
        return;
      }

      if (res?.error) {
        setError(res.error || "Login failed");
      } else {
        // success
        await new Promise((r) => setTimeout(r, 300));
        router.replace("/dashboard");
      }
    } catch (err) {
      console.error("SignIn error:", err);
      setError("Network error. Please try again.");
    } finally {
      setIsEmailLoading(false);
    }
  };

  const handleGoogleLogin = () => {
    setIsGoogleLoading(true);
    // Single call, fixed callback URL
    signIn("google", { callbackUrl: `${window.location.origin}/dashboard` });
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

//   return (
//     <div className="min-h-screen bg-gradient-to-br from-purple-50 via-blue-50 to-indigo-100 flex items-center justify-center p-2.5">
//       <div className="w-full max-w-md">
//         {/* Back to Home */}
//         <Link
//           href="/"
//           className="inline-flex items-center text-purple-600 hover:text-purple-700 mb-4 transition-colors"
//         >
//           <ArrowLeft className="w-4 h-4 mr-2" />
//           Back to Home
//         </Link>

//         {/* Login Card */}
//         <div className="bg-white/70 backdrop-blur-sm rounded-3xl p-8 border border-white/20 shadow-xl">
//           {/* Header */}
//           <div className="text-center mb-4">
//             <div className="flex justify-center mb-4">
//               <div className="w-16 h-16 bg-gradient-to-r from-purple-600 to-blue-600 rounded-2xl flex items-center justify-center">
//                 <img
//                   src="/chatterly_logo.png"
//                   alt="logo"
//                   className="w-full h-full object-cover rounded-md"
//                 />
//               </div>
//             </div>
//             <h1 className="text-3xl font-bold bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent mb-2">
//               Welcome Back
//             </h1>
//             <p className="text-gray-600">Sign in to continue your journey</p>
//           </div>

//           {/* Error Message */}
//           {error && (
//             <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-6">
//               {error}
//             </div>
//           )}

//           <div className="my-2 text-center">
//             {/* Demo Warning */}
//             <div className="bg-yellow-50 border border-yellow-300 text-yellow-800 px-4 py-3 rounded-xl mb-4 text-sm text-center">
//               ⚠️ <strong>Educational Demo Only</strong><br />
//               This is a student-built collaborative AI chat project.<br />
//               <strong>Do NOT use real passwords or personal information.</strong>
//             </div>
//             {/* <div className="bg-yellow-50 border border-yellow-300 text-yellow-800 px-3 py-2 rounded-lg text-sm text-center mb-3">
//               Demo project — do not use real credentials.
//             </div> */}
//             <button
//               onClick={handleGoogleLogin}
//               disabled={isGoogleLoading}
//               className="w-full bg-white border border-gray-400 text-gray-700 py-3 rounded-xl font-medium hover:shadow-xl hover:shadow-gray-300/70 transition-all duration-300 flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
//             >
//               {isGoogleLoading ? (
//                 <div className="flex items-center justify-center">
//                   <div className="w-5 h-5 border-2 border-gray-300 border-t-transparent rounded-full animate-spin mr-2"></div>
//                   Signing In...
//                 </div>
//               ) : (
//                 <>
//                   <img
//                     src="google-logo.png"
//                     alt="Google"
//                     className="w-5 h-5 mr-2"
//                   />
//                   Continue with Google
//                 </>
//               )}
//             </button>
//             <p className="text-xs text-gray-500 mt-2">
//               Google login is used only for demo authentication.
//             </p>

//             <p className="text-gray-500 mb-2 mt-4">or sign in with</p>
//           </div>
//           {/* Login Form */}
//           <form onSubmit={handleSubmit} className="space-y-6 mb-6">
//             <div>
//               <label
//                 htmlFor="email"
//                 className="block text-sm font-medium text-gray-700 mb-2"
//               >
//                 Email Address
//               </label>
//               <input
//                 type="email"
//                 id="email"
//                 name="email"
//                 value={formData.email}
//                 onChange={handleChange}
//                 required
//                 className="w-full px-4 py-3 bg-white/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all duration-300"
//                 placeholder="Enter your email"
//               />
//             </div>

//             <div>
//               <label
//                 htmlFor="password"
//                 className="block text-sm font-medium text-gray-700 mb-2"
//               >
//                 Password
//               </label>
//               <div className="relative">
//                 <input
//                   type={showPassword ? "text" : "password"}
//                   id="password"
//                   name="password"
//                   value={formData.password}
//                   onChange={handleChange}
//                   required
//                   className="w-full px-4 py-3 bg-white/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all duration-300 pr-12"
//                   placeholder="Enter your password"
//                 />
//                 <button
//                   type="button"
//                   onClick={() => setShowPassword(!showPassword)}
//                   className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
//                 >
//                   {showPassword ? (
//                     <EyeOff className="w-5 h-5" />
//                   ) : (
//                     <Eye className="w-5 h-5" />
//                   )}
//                 </button>
//               </div>
//             </div>

//             {/* Terms */}
//             <div className="flex items-center">
//               <input
//                 type="checkbox"
//                 checked={agreed}
//                 onChange={(e) => setAgreed(e.target.checked)}
//                 required
//                 className="rounded border-gray-300 text-purple-600 focus:ring-purple-500"
//               />
//               <span className="ml-2 text-sm text-gray-600">
//                 I agree to the{" "}
//                 <a
//                   href="/terms"
//                   className="text-purple-600 hover:text-purple-700 transition-colors"
//                 >
//                   Terms of Use
//                 </a>{" "}
//                 and{" "}
//                 <a
//                   href="/privacy-policy"
//                   className="text-purple-600 hover:text-purple-700 transition-colors"
//                 >
//                   Privacy Policy
//                 </a>
//               </span>
//             </div>

//             <button
//               type="submit"
//               disabled={isEmailLoading}
//               className="w-full bg-gradient-to-r from-purple-600 to-blue-600 text-white py-3 rounded-xl font-semibold hover:shadow-lg transition-all duration-300 transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
//             >
//               {isEmailLoading ? (
//                 <div className="flex items-center justify-center">
//                   <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
//                   Signing In...
//                 </div>
//               ) : (
//                 "Sign In"
//               )}
//             </button>
//           </form>

//           {/* Sign Up Link */}
//           <div className="text-center mt-6">
//             <p className="text-gray-600">
//               Don't have an account?{" "}
//               <Link
//                 href="/signup"
//                 className="text-purple-600 hover:text-purple-700 font-semibold transition-colors"
//               >
//                 Sign up here
//               </Link>
//             </p>
//           </div>
//         </div>
//       </div>
//     </div>
//   );
// }

return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300;0,9..144,400;1,9..144,300;1,9..144,400&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500&display=swap');
        body { font-family: 'DM Sans', sans-serif; background: #F3EDE1; }
        .serif { font-family: 'Fraunces', serif; }
        input:focus { outline: none; box-shadow: 0 0 0 2px #5C6B5C44; border-color: #5C6B5C !important; }
        input[type="checkbox"]:focus { box-shadow: 0 0 0 2px #5C6B5C44; }
        .btn-main:hover { background: #3A4A3A; }
        .btn-google:hover { background: #EDE7DA; }
        .back-link:hover { color: #1C1F1A; }
        .link-sage:hover { color: #3A4A3A; }
      `}</style>

      <div className="min-h-screen bg-[#F3EDE1] flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-[420px]">

          {/* Back */}
          <div className="flex items-center justify-between mb-6">
            <Link
              href="/"
              className="back-link inline-flex items-center gap-1.5 text-sm text-[#7A7568] no-underline transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to home
            </Link>
            <ThemeToggle />
          </div>

          {/* Card */}
          <div className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-2xl p-8 shadow-sm">

            {/* Header */}
            <div className="flex items-center gap-3 mb-7">
              <div className="w-9 h-9 rounded-lg overflow-hidden border border-[#D6CFBF] flex-shrink-0">
                <img src="/chatterly_logo.png" alt="logo" className="w-full h-full object-cover" />
              </div>
              <div>
                <h1 className="serif text-[1.5rem] leading-tight tracking-tight text-[#1C1F1A]">Welcome back</h1>
                <p className="text-xs text-[#A09B92] mt-0.5">Sign in to continue</p>
              </div>
            </div>

            {/* Error */}
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3.5 py-2.5 rounded-lg mb-5">
                {error}
              </div>
            )}

            {/* Demo warning */}
            <div className="bg-[#FBF4DC] border border-[#E8D98A] text-[#7A6A1A] text-xs px-3.5 py-2.5 rounded-lg mb-5 leading-relaxed">
              <span className="font-medium">Educational demo only</span> — do not use real passwords or personal information.
            </div>

            {/* Google */}
            <button
              onClick={handleGoogleLogin}
              disabled={isGoogleLoading}
              className="btn-google w-full bg-[#F3EDE1] border border-[#D6CFBF] text-[#1C1F1A] text-sm py-2.5 rounded-lg font-medium transition-colors flex items-center justify-center gap-2 mb-1 cursor-pointer disabled:opacity-50"
            >
              {isGoogleLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-[#D6CFBF] border-t-[#5C6B5C] rounded-full animate-spin" />
                  Signing in…
                </>
              ) : (
                <>
                  <img src="google-logo.png" alt="Google" className="w-4 h-4" />
                  Continue with Google
                </>
              )}
            </button>
            <p className="text-[0.7rem] text-[#A09B92] text-center mb-5">Used for demo authentication only.</p>

            {/* Divider */}
            <div className="flex items-center gap-3 mb-5">
              <div className="flex-1 h-px bg-[#D6CFBF]" />
              <span className="text-xs text-[#A09B92]">or sign in with email</span>
              <div className="flex-1 h-px bg-[#D6CFBF]" />
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4 mb-5">
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-[#1C1F1A] mb-1.5">
                  Email address
                </label>
                <input
                  type="email"
                  id="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 bg-white border border-[#D6CFBF] rounded-lg text-sm text-[#1C1F1A] placeholder-[#C4BDB0] transition-all"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="password" className="block text-sm font-medium text-[#1C1F1A]">
                    Password
                  </label>
                  <Link href="/forgot-password" className="link-sage text-xs text-[#5C6B5C] no-underline">
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    id="password"
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    required
                    placeholder="Enter your password"
                    className="w-full px-3.5 py-2.5 bg-white border border-[#D6CFBF] rounded-lg text-sm text-[#1C1F1A] placeholder-[#C4BDB0] transition-all pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A09B92] hover:text-[#5C6B5C] transition-colors bg-transparent border-none cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Terms */}
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={e => setAgreed(e.target.checked)}
                  required
                  className="mt-0.5 rounded border-[#D6CFBF] accent-[#5C6B5C]"
                />
                <span className="text-xs text-[#7A7568] leading-relaxed">
                  I agree to the{" "}
                  <a href="/terms" className="link-sage text-[#5C6B5C] transition-colors no-underline">Terms of Use</a>
                  {" "}and{" "}
                  <a href="/privacy-policy" className="link-sage text-[#5C6B5C] transition-colors no-underline">Privacy Policy</a>
                </span>
              </label>

              <button
                type="submit"
                disabled={isEmailLoading}
                className="btn-main w-full bg-[#1C1F1A] text-[#F3EDE1] text-sm font-medium py-2.5 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {isEmailLoading ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="w-4 h-4 border-2 border-[#F3EDE1]/40 border-t-[#F3EDE1] rounded-full animate-spin" />
                    Signing in…
                  </span>
                ) : "Sign in"}
              </button>
            </form>

            {/* Sign up link */}
            <p className="text-center text-sm text-[#7A7568]">
              Don't have an account?{" "}
              <Link href="/signup" className="link-sage text-[#4a534a] font-medium no-underline transition-colors">
                Sign up
              </Link>
            </p>
          </div>
        </div>
      </div>
    </>
  );
}