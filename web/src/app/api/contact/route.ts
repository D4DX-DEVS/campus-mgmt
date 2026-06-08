import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOrgContext } from "@/lib/org";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim();
    const message = String(body.message || "").trim();
    const phone = String(body.phone || "").trim();
    const subject = String(body.subject || "").trim();

    if (!name || !email || !message) {
      return NextResponse.json(
        { error: "Name, email and message are required." },
        { status: 400 },
      );
    }
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    if (!emailOk) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 },
      );
    }
    if (message.length > 5000) {
      return NextResponse.json(
        { error: "Message is too long." },
        { status: 400 },
      );
    }

    // Store against the resolved organization in Mongo when available,
    // otherwise fall back to the legacy Postgres table.
    let stored = false;
    if (process.env.MONGODB_URI) {
      try {
        const ctx = await getOrgContext();
        if (ctx.resolved) {
          const { ContactMessage } = await import("@campus/shared");
          await ContactMessage.create({
            organizationId: ctx.branding.organizationId,
            name,
            email,
            phone,
            subject,
            message,
          });
          stored = true;
        }
      } catch {
        // fall through to Postgres
      }
    }

    if (!stored) {
      await prisma.contactMessage.create({
        data: { name, email, phone, subject, message },
      });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Could not send message. Please try again later." },
      { status: 500 },
    );
  }
}
