import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { readDb, toPublicUser } from "@/lib/store";

export async function GET() {
  const session = getSession();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  const db = readDb();
  const user = db.users.find((u) => u.id === session.sub && u.active);
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  return NextResponse.json({ user: toPublicUser(user) });
}
