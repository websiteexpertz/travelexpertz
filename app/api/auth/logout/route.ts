import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const response = NextResponse.json(
    { message: "Logged out successfully" },
    { status: 200 }
  );

  // Clear all auth cookies by setting them to expired
  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 0, // Expire immediately
    expires: new Date(0),
  };

  response.cookies.set("accessToken", "", cookieOptions);
  response.cookies.set("ownerToken", "", cookieOptions);
  response.cookies.set("token", "", cookieOptions);
  response.cookies.set("authToken", "", cookieOptions);

  return response;
}
