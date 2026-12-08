import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser, isValidObjectId } from "@/lib/auth";
import { calculateSm2NextState } from "@/lib/sm2";
import { ObjectId } from "mongodb";

export async function GET(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const now = new Date();
    const cards = await db
      .collection("study_decks")
      .find({ userEmail: user.email })
      .sort({ nextReviewAt: 1 })
      .limit(200)
      .toArray();

    const formatted = cards.map((c) => ({
      id: c._id.toString(),
      front: c.front,
      back: c.back,
      deckName: c.deckName || "General Study",
      repetitions: c.repetitions ?? 0,
      intervalDays: c.intervalDays ?? 0,
      easeFactor: c.easeFactor ?? 2.5,
      nextReviewAt: c.nextReviewAt,
      isDue: !c.nextReviewAt || new Date(c.nextReviewAt) <= now,
    }));

    const dueCards = formatted.filter((c) => c.isDue);
    const mastered = formatted.filter((c) => c.repetitions >= 3).length;

    return NextResponse.json({
      success: true,
      cards: formatted,
      dueCards,
      stats: {
        total: formatted.length,
        due: dueCards.length,
        mastered,
      },
    });
  } catch (error) {
    console.error("Study deck GET error:", error);
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { cards = [], deckName = "AI Study Deck", convoId = null } = await req.json();
    if (!Array.isArray(cards) || cards.length === 0) {
      return NextResponse.json({ message: "No cards provided" }, { status: 400 });
    }

    const now = new Date();
    const cleanDeckName = String(deckName || "AI Study Deck").trim().slice(0, 80);
    let added = 0;

    for (const raw of cards.slice(0, 30)) {
      const front = String(raw?.front || "").trim().slice(0, 400);
      const back = String(raw?.back || "").trim().slice(0, 800);
      if (!front || !back) continue;

      const existing = await db.collection("study_decks").findOne({
        userEmail: user.email,
        front,
      });
      if (existing) continue;

      await db.collection("study_decks").insertOne({
        userEmail: user.email,
        convoId: isValidObjectId(String(convoId || "")) ? String(convoId) : null,
        deckName: cleanDeckName,
        front,
        back,
        repetitions: 0,
        intervalDays: 0,
        easeFactor: 2.5,
        nextReviewAt: now,
        createdAt: now,
      });
      added += 1;
    }

    return NextResponse.json({ success: true, added });
  } catch (error) {
    console.error("Study deck POST error:", error);
    return NextResponse.json({ message: "Failed to save study cards" }, { status: 500 });
  }
}

export async function PATCH(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { cardId, rating } = await req.json();
    if (!isValidObjectId(cardId)) {
      return NextResponse.json({ message: "Invalid cardId" }, { status: 400 });
    }

    const card = await db.collection("study_decks").findOne({
      _id: new ObjectId(cardId),
      userEmail: user.email,
    });
    if (!card) {
      return NextResponse.json({ message: "Card not found" }, { status: 404 });
    }

    const nextState = calculateSm2NextState(card, rating, new Date());
    await db
      .collection("study_decks")
      .updateOne({ _id: card._id }, { $set: nextState });

    return NextResponse.json({
      success: true,
      card: {
        id: card._id.toString(),
        front: card.front,
        back: card.back,
        deckName: card.deckName,
        ...nextState,
      },
    });
  } catch (error) {
    console.error("Study deck PATCH error:", error);
    return NextResponse.json({ message: "Failed to grade card" }, { status: 500 });
  }
}

export async function DELETE(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!isValidObjectId(id)) {
      return NextResponse.json({ message: "Invalid card id" }, { status: 400 });
    }

    await db.collection("study_decks").deleteOne({
      _id: new ObjectId(id),
      userEmail: user.email,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Study deck DELETE error:", error);
    return NextResponse.json({ message: "Failed to delete card" }, { status: 500 });
  }
}
