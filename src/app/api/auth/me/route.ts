import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { dbGetUser, toPublicUser } from "@/lib/db";

export async function GET() {
  const session = getSession();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  const user = dbGetUser(session.sub);
  if (!user || !user.active) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  return NextResponse.json({ user: toPublicUser(user) });
}
