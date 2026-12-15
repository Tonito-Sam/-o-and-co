import { tourSoundtracks } from "./soundtracks";

export type SpaceCategory = "office" | "meeting" | "shared" | "event" | "reception" | "workspace";

export type TourHotspot = {
  x: number;            // % from left (0–100)
  y: number;            // % from top  (0–100)
  label: string;
  toSpaceId?: string;   // if set, clicking navigates to that space in the same tour
  /** Precise Pannellum coordinates; when set, these override the x/y mapping. */
  yaw?: number;         // -180..180
  pitch?: number;       // -90..90
};

export type TourSpace = {
  id: string;                 // unique across ALL branches, e.g. "kyalami-boardroom"
  name: string;               // "Boardroom", "Private Office A", "Grand Hall"
  category: SpaceCategory;
  capacity?: string;          // "Seats 12", "Up to 80 guests"
  description: string;
  image: string;              // main still image
  images?: string[];          // additional views of the same space
  panorama?: string;          // optional 360° equirect (Tier B)
  hotspots?: TourHotspot[];
  isClosingFrame?: boolean;
};

export type Tour = {
  id: "kyalami" | "rosebank" | "union-station";
  branchName: string;
  tagline: string;
  address: string;
  coverImage: string;
  soundtrack: string;
  spaces: TourSpace[];
};

const kyalamiPhotos = import.meta.glob<string>("../assets/virtual-tour/kyalami-enhanced/*.jpg", {
  eager: true,
  query: "?url",
  import: "default",
});
const kyalamiSpacePhotos = import.meta.glob<string>(
  "../assets/virtual-tour/kyalami-spaces-enhanced/*.jpg",
  {
    eager: true,
    query: "?url",
    import: "default",
  },
);
const rosebankPhotos = import.meta.glob<string>("../assets/virtual-tour/rosebank/*.jpg", {
  eager: true,
  query: "?url",
  import: "default",
});
const unionStationPhotos = import.meta.glob<string>("../assets/virtual-tour/union-station/*.jpg", {
  eager: true,
  query: "?url",
  import: "default",
});
const unionStationGalleryPhotos = import.meta.glob<string>(
  "../assets/union-station-gallery/*.jpg",
  { eager: true, query: "?url", import: "default" },
);

function photoUrl(photos: Record<string, string>, filename: string) {
  const image = Object.entries(photos).find(([path]) => path.endsWith(`/${filename}.jpg`))?.[1];
  if (!image) throw new Error(`Missing virtual tour photo: ${filename}`);
  return image;
}

function kyalamiSpaceViews(prefix: string, count: number) {
  return Array.from({ length: count }, (_, index) =>
    photoUrl(kyalamiSpacePhotos, `${prefix}-${String(index + 1).padStart(2, "0")}`),
  );
}

function unionStationGalleryPhotoUrl(filename: string) {
  const image = Object.entries(unionStationGalleryPhotos)
    .find(([path]) => path.endsWith(`/archive-${filename}.jpg`))?.[1];
  if (!image) throw new Error(`Missing Union Station gallery photo: ${filename}`);
  return image;
}

function unionStationGalleryViews(currentImage: string, filenames: string[]) {
  return [...filenames.map(unionStationGalleryPhotoUrl), currentImage];
}

function additionalSpaces(
  tourId: Tour["id"],
  branchName: string,
  photos: Record<string, string>,
  usedPhotos: Set<string>,
): TourSpace[] {
  return Object.entries(photos)
    .sort(([a], [b]) => a.localeCompare(b))
    .filter(([path]) => !usedPhotos.has(path.split("/").pop()?.replace(/\.jpg$/i, "") ?? ""))
    .map(([path, image], index) => {
      const filename = path.split("/").pop()?.replace(/\.jpg$/i, "") ?? `${index + 1}`;
      const idSuffix = filename.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
      return {
        id: `${tourId}-${idSuffix}`,
        name: `${branchName} space ${String(index + 1).padStart(2, "0")}`,
        category: "workspace",
        description: `Explore another view of the Office & Co ${branchName} workspace.`,
        image,
      };
    });
}

/* ------------------------------------------------------------------ */
/* KYALAMI — private offices, boardrooms, shared space                 */
/* ------------------------------------------------------------------ */
const kyalami: Tour = {
  id: "kyalami",
  branchName: "Kyalami",
  tagline: "Private offices, boardrooms and shared space.",
  address: "Kyalami Business Park, Midrand",
  coverImage: photoUrl(kyalamiPhotos, "_IGN3172"),
  soundtrack: tourSoundtracks.kyalami,
  spaces: [
    {
      id: "kyalami-reception",
      name: "Reception",
      category: "reception",
      description: "A calm first impression for your visitors.",
      image: photoUrl(kyalamiPhotos, "_IGN3293"),
      images: [photoUrl(kyalamiPhotos, "_IGN3293"), ...kyalamiSpaceViews("reception", 5)],
      hotspots: [
        { x: 60, y: 55, label: "Boardroom →", toSpaceId: "kyalami-boardroom" },
      ],
    },
    {
      id: "kyalami-boardroom",
      name: "Boardroom",
      category: "meeting",
      capacity: "Seats 12",
      description: "AV-ready boardroom for client sessions and team reviews.",
      image: photoUrl(kyalamiPhotos, "_IGN3275"),
      hotspots: [
        { x: 25, y: 65, label: "Private offices →", toSpaceId: "kyalami-office-a" },
      ],
    },
    {
      id: "kyalami-office-a",
      name: "Private Office A",
      category: "office",
      capacity: "Fits 2–4",
      description: "A furnished, lockable office — yours from day one.",
      image: photoUrl(kyalamiPhotos, "_IGN3195"),
      hotspots: [
        { x: 70, y: 60, label: "Office B →", toSpaceId: "kyalami-office-b" },
      ],
    },
    {
      id: "kyalami-office-b",
      name: "Private Office B",
      category: "office",
      capacity: "Fits 3–6",
      description: "A slightly larger office for a growing team.",
      image: photoUrl(kyalamiPhotos, "_IGN3235"),
    },
    {
      id: "kyalami-office-c",
      name: "Private Office C",
      category: "office",
      capacity: "Fits 4–8",
      description: "Corner office with natural light and storage.",
      image: photoUrl(kyalamiPhotos, "_IGN3368"),
    },
    {
      id: "kyalami-auditorium",
      name: "Auditorium",
      category: "event",
      description: "A bright presentation venue with flexible seating.",
      image: photoUrl(kyalamiSpacePhotos, "auditorium-01"),
      images: kyalamiSpaceViews("auditorium", 4),
    },
    {
      id: "kyalami-boardroom-2",
      name: "Boardroom 2",
      category: "meeting",
      description: "A private boardroom for team discussions and client meetings.",
      image: photoUrl(kyalamiSpacePhotos, "boardroom-2-01"),
      images: kyalamiSpaceViews("boardroom-2", 4),
    },
    {
      id: "kyalami-boardroom-3",
      name: "Boardroom 3",
      category: "meeting",
      description: "A relaxed meeting space for focused conversations.",
      image: photoUrl(kyalamiSpacePhotos, "boardroom-3-01"),
      images: kyalamiSpaceViews("boardroom-3", 6),
    },
    {
      id: "kyalami-meeting-room-1",
      name: "Meeting Room 1",
      category: "meeting",
      description: "A compact meeting room with a central table and screen.",
      image: photoUrl(kyalamiSpacePhotos, "meeting-1-01"),
      images: kyalamiSpaceViews("meeting-1", 3),
    },
    {
      id: "kyalami-meeting-room-2",
      name: "Meeting Room 2",
      category: "meeting",
      description: "A smaller meeting room with a comfortable lounge setting.",
      image: photoUrl(kyalamiSpacePhotos, "meeting-2-01"),
      images: kyalamiSpaceViews("meeting-2", 4),
    },
    {
      id: "kyalami-cafe",
      name: "Cafe",
      category: "shared",
      description: "A welcoming cafe and casual gathering space.",
      image: photoUrl(kyalamiSpacePhotos, "cafe-01"),
      images: kyalamiSpaceViews("cafe", 6),
    },
    {
      id: "kyalami-shared-lounge",
      name: "Shared Lounge",
      category: "shared",
      description: "Comfortable shared seating for a break or informal conversation.",
      image: photoUrl(kyalamiSpacePhotos, "shared-lounge-01"),
      images: kyalamiSpaceViews("shared-lounge", 5),
    },
    {
      id: "kyalami-courtyard",
      name: "Courtyard",
      category: "shared",
      description: "An outdoor seating area with space to gather and unwind.",
      image: photoUrl(kyalamiSpacePhotos, "courtyard-01"),
      images: kyalamiSpaceViews("courtyard", 4),
    },
    ...additionalSpaces(
      "kyalami",
      "Kyalami",
      kyalamiPhotos,
      new Set(["_IGN3172", "_IGN3293", "_IGN3275", "_IGN3195", "_IGN3235", "_IGN3368", "_IGN3398"]),
    ),
  ],
};

/* ------------------------------------------------------------------ */
/* ROSEBANK — its own distinct spaces                                  */
/* ------------------------------------------------------------------ */
const rosebank: Tour = {
  id: "rosebank",
  branchName: "Rosebank",
  tagline: "Private offices and shared workspace in Rosebank.",
  address: "Rosebank, Johannesburg",
  coverImage: photoUrl(rosebankPhotos, "rosebank-cover-enhanced"),
  soundtrack: tourSoundtracks.rosebank,
  spaces: [
    {
      id: "rosebank-lounge",
      name: "Shared Lounge",
      category: "shared",
      capacity: "Open seating",
      description: "The social heart of the branch — coffee, couches, conversation.",
      image: photoUrl(rosebankPhotos, "rosebank-lounge-enhanced"),
      images: [
        photoUrl(rosebankPhotos, "rosebank-lounge-enhanced"),
        photoUrl(rosebankPhotos, "rosebank-reception-enhanced"),
      ],
      hotspots: [
        { x: 55, y: 60, label: "Meeting room →", toSpaceId: "rosebank-meeting" },
      ],
    },
    {
      id: "rosebank-meeting",
      name: "Meeting Room",
      category: "meeting",
      capacity: "Seats 8",
      description: "A boardroom for team stand-ups and client calls.",
      image: photoUrl(rosebankPhotos, "rosebank-boardroom-enhanced"),
      images: [
        photoUrl(rosebankPhotos, "rosebank-boardroom-enhanced"),
        photoUrl(rosebankPhotos, "rosebank-boardroom-2-enhanced"),
        photoUrl(rosebankPhotos, "rosebank-boardroom-3-enhanced"),
      ],
      hotspots: [
        { x: 40, y: 55, label: "Private office →", toSpaceId: "rosebank-office" },
      ],
    },
    {
      id: "rosebank-office",
      name: "Private Office",
      category: "office",
      capacity: "Fits 2–5",
      description: "Furnished, lockable office off the shared corridor.",
      image: photoUrl(rosebankPhotos, "rosebank-office-enhanced"),
      images: [
        photoUrl(rosebankPhotos, "rosebank-office-enhanced"),
        photoUrl(rosebankPhotos, "rosebank-office-2-enhanced"),
      ],
    },
    ...additionalSpaces(
      "rosebank",
      "Rosebank",
      rosebankPhotos,
      new Set([
        "_IGN3163",
        "_IGN3053",
        "_IGN3066",
        "_IGN3107",
        "rosebank-cover-enhanced",
        "rosebank-lounge-enhanced",
        "rosebank-reception-enhanced",
        "rosebank-boardroom-enhanced",
        "rosebank-boardroom-2-enhanced",
        "rosebank-boardroom-3-enhanced",
        "rosebank-office-enhanced",
        "rosebank-office-2-enhanced",
      ]),
    ),
  ],
};

/* ------------------------------------------------------------------ */
/* UNION STATION — events only                                         */
/* ------------------------------------------------------------------ */
const unionStation: Tour = {
  id: "union-station",
  branchName: "Union Station",
  tagline: "A distinctive venue for company events.",
  address: "Johannesburg",
  coverImage: unionStationGalleryPhotoUrl("_IGN3329"),
  soundtrack: tourSoundtracks["union-station"],
  spaces: [
    {
      id: "us-grand-hall",
      name: "Grand Hall",
      category: "event",
      capacity: "Up to 120 guests",
      description: "A grand room for conferences, launches and dinners.",
      image: photoUrl(unionStationPhotos, "_IGN3328"),
      images: unionStationGalleryViews(photoUrl(unionStationPhotos, "_IGN3328"), [
        "_IGN3328", "_IGN3329", "_IGN3330", "_IGN3331", "_IGN3332", "_IGN3333",
      ]),
      hotspots: [
        { x: 70, y: 60, label: "Garden patio →", toSpaceId: "us-garden" },
      ],
    },
    {
      id: "us-garden",
      name: "Garden Patio",
      category: "event",
      capacity: "Up to 60 guests",
      description: "An outdoor space for receptions and breaks.",
      image: photoUrl(unionStationPhotos, "_IGN3322"),
      images: unionStationGalleryViews(photoUrl(unionStationPhotos, "_IGN3322"), [
        "_IGN3313", "_IGN3314", "_IGN3315", "_IGN3349", "_IGN3443", "_IGN3444",
      ]),
      hotspots: [
        { x: 30, y: 55, label: "Dining room →", toSpaceId: "us-dining" },
      ],
    },
    {
      id: "us-dining",
      name: "Event Dining",
      category: "event",
      capacity: "Seats 40",
      description: "A dining setup for celebrations and long tables.",
      image: photoUrl(unionStationPhotos, "_IGN3304"),
      images: unionStationGalleryViews(photoUrl(unionStationPhotos, "_IGN3304"), [
        "_IGN3301", "_IGN3302", "_IGN3304", "_IGN3305", "_IGN3311", "_IGN3312",
        "_IGN3323", "_IGN3324", "_IGN3325", "_IGN3326", "_IGN3334", "_IGN3335",
        "_IGN3336", "_IGN3337",
      ]),
      hotspots: [
        { x: 60, y: 55, label: "Intimate dining →", toSpaceId: "us-intimate" },
      ],
    },
    {
      id: "us-intimate",
      name: "Dining Room",
      category: "event",
      capacity: "Seats 12",
      description: "An intimate room for board dinners and small gatherings.",
      image: photoUrl(unionStationPhotos, "_IGN3303"),
      images: unionStationGalleryViews(photoUrl(unionStationPhotos, "_IGN3303"), [
        "_IGN3303", "_IGN3306", "_IGN3307", "_IGN3308", "_IGN3309", "_IGN3310",
      ]),
    },
    {
      id: "us-bar-terrace",
      name: "Bar & Terrace",
      category: "event",
      description: "A bar and outdoor seating area for relaxed event gatherings.",
      image: unionStationGalleryPhotoUrl("_IGN3338"),
      images: unionStationGalleryViews(unionStationGalleryPhotoUrl("_IGN3338"), [
        "_IGN3327", "_IGN3338", "_IGN3339", "_IGN3340", "_IGN3342", "_IGN3343",
        "_IGN3344", "_IGN3345", "_IGN3346", "_IGN3347", "_IGN3348",
      ]),
    },
    ...additionalSpaces(
      "union-station",
      "Union Station",
      unionStationPhotos,
      new Set(["_IGN3339", "_IGN3328", "_IGN3322", "_IGN3304", "_IGN3303"]),
    ),
  ],
};

export const tours: Record<Tour["id"], Tour> = {
  kyalami,
  rosebank,
  "union-station": unionStation,
};
