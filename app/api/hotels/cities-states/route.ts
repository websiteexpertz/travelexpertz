import { NextRequest, NextResponse } from "next/server";
import { MongoClient } from "mongodb";

const MONGODB_URI = process.env.MONGODB_URI || "";
const MONGODB_DB = process.env.MONGODB_DB || "travelexpertz";

export async function GET(request: NextRequest) {
  let client: MongoClient | null = null;
  try {
    if (!MONGODB_URI) {
      return NextResponse.json(
        { error: "Database not configured", data: { states: [], cities: [] } },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const state = searchParams.get("state");

    client = new MongoClient(MONGODB_URI);
    await client.connect();

    const db = client.db(MONGODB_DB);
    const hotelsCollection = db.collection("hotels");
    const destinationStatesCollection = db.collection("hotel_destination_states");

    // States from active hotels
    const hotelStates = await hotelsCollection
      .aggregate([
        { $match: { active: { $ne: false }, state: { $exists: true, $ne: "" } } },
        { $group: { _id: "$state" } },
        { $sort: { _id: 1 } },
      ])
      .toArray();

    // States from the destination CMS (hotel_destination_states) — this is the
    // canonical list of states/UTs and cities used across the admin panel.
    const destinationStates = await destinationStatesCollection
      .aggregate([
        { $match: { stateName: { $exists: true, $ne: "" } } },
        { $group: { _id: "$stateName" } },
        { $sort: { _id: 1 } },
      ])
      .toArray();

    // Merge + dedupe case-insensitively, preferring the destination CMS name
    const statesMap = new Map<string, string>();
    for (const s of destinationStates) {
      const name = String(s._id || "").trim();
      if (name) statesMap.set(name.toLowerCase(), name);
    }
    for (const s of hotelStates) {
      const name = String(s._id || "").trim();
      if (name && !statesMap.has(name.toLowerCase())) {
        statesMap.set(name.toLowerCase(), name);
      }
    }
    const states = Array.from(statesMap.values()).sort((a, b) =>
      a.localeCompare(b)
    );

    if (state) {
      // Cities for the requested state: hotels first, then destination CMS
      const hotelCities = await hotelsCollection
        .aggregate([
          {
            $match: {
              active: { $ne: false },
              state: state,
              city: { $exists: true, $ne: "" },
            },
          },
          { $group: { _id: "$city" } },
          { $sort: { _id: 1 } },
        ])
        .toArray();

      const destinationCities = await destinationStatesCollection
        .aggregate([
          {
            $match: {
              stateName: { $regex: new RegExp(`^${state.replace(/[-[\]{}()*+?.,\\^$|#]/g, "\\$&")}$`, "i") },
              cityName: { $exists: true, $nin: ["", null] },
            },
          },
          { $group: { _id: "$cityName" } },
          { $sort: { _id: 1 } },
        ])
        .toArray();

      const citiesMap = new Map<string, string>();
      for (const c of [...destinationCities, ...hotelCities]) {
        const name = String(c._id || "").trim();
        if (name) citiesMap.set(name.toLowerCase(), name);
      }
      const cities = Array.from(citiesMap.values()).sort((a, b) =>
        a.localeCompare(b)
      );

      return NextResponse.json({
        state: state,
        cities,
      });
    }

    return NextResponse.json({
      states,
    });
  } catch (error) {
    console.error("Error fetching hotel cities/states:", error);
    return NextResponse.json(
      { error: "Failed to fetch data", data: { states: [], cities: [] } },
      { status: 500 }
    );
  } finally {
    if (client) {
      await client.close();
    }
  }
}
