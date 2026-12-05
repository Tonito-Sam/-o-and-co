import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Images } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getSupabaseClient } from "@/lib/supabase";

type GalleryPhotoRow = {
  space_id: string;
  branch_name: string;
  space_name: string;
  category: string;
  status: string;
  capacity: number | null;
  area_sqm: number | null;
  photo_id: string;
  object_path: string;
  source_filename: string;
  caption: string | null;
  sort_order: number;
};

type GalleryPhoto = {
  id: string;
  source_filename: string;
  caption: string | null;
  sort_order: number;
  signedUrl: string;
};

type GallerySpace = {
  id: string;
  branch_name: string;
  name: string;
  category: string;
  status: string;
  capacity: number | null;
  area_sqm: number | null;
  photos: GalleryPhoto[];
};

export function AvailableFacilitySpacesGallery() {
  const [spaces, setSpaces] = useState<GallerySpace[]>([]);
  const [selectedSpace, setSelectedSpace] = useState<GallerySpace | null>(null);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const loadGallery = async () => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        setError("Workspace data is not configured.");
        setLoading(false);
        return;
      }

      const { data, error: galleryError } = await supabase.rpc(
        "get_available_facility_space_gallery",
      );
      if (!active) return;
      if (galleryError) {
        setError(`Could not load available-space photos: ${galleryError.message}`);
        setLoading(false);
        return;
      }

      const rows = (data ?? []) as GalleryPhotoRow[];
      const paths = [...new Set(rows.map((row) => row.object_path))];
      if (!paths.length) {
        setSpaces([]);
        setLoading(false);
        return;
      }

      const { data: signedPhotos, error: signedError } = await supabase.storage
        .from("facility-space-photos")
        .createSignedUrls(paths, 60 * 60);
      if (!active) return;
      if (signedError) {
        setError(`Could not open available-space photos: ${signedError.message}`);
        setLoading(false);
        return;
      }

      const signedUrlByPath = new Map(
        (signedPhotos ?? [])
          .filter((photo) => photo.path && photo.signedUrl && !photo.error)
          .map((photo) => [photo.path as string, photo.signedUrl as string]),
      );
      const spacesById = new Map<string, GallerySpace>();
      for (const row of rows) {
        const signedUrl = signedUrlByPath.get(row.object_path);
        if (!signedUrl) continue;
        const space = spacesById.get(row.space_id) ?? {
          id: row.space_id,
          branch_name: row.branch_name,
          name: row.space_name,
          category: row.category,
          status: row.status,
          capacity: row.capacity,
          area_sqm: row.area_sqm,
          photos: [],
        };
        space.photos.push({
          id: row.photo_id,
          source_filename: row.source_filename,
          caption: row.caption,
          sort_order: row.sort_order,
          signedUrl,
        });
        spacesById.set(row.space_id, space);
      }
      setSpaces([...spacesById.values()].map((space) => ({
        ...space,
        photos: space.photos.sort(
          (a, b) => a.sort_order - b.sort_order || a.source_filename.localeCompare(b.source_filename),
        ),
      })));
      const missingPhoto = (signedPhotos ?? []).find((photo) => photo.error);
      setError(missingPhoto?.error ? `Some photos could not be opened: ${missingPhoto.error}` : "");
      setLoading(false);
    };

    void loadGallery().catch((cause: unknown) => {
      if (!active) return;
      setError(cause instanceof Error ? cause.message : "Could not load available-space photos.");
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const selectedPhoto = selectedSpace?.photos[photoIndex] ?? null;

  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-display text-lg font-semibold">Available offices and spaces</h2>
        <p className="text-sm text-muted-foreground">Click a photo to view the space and its gallery.</p>
      </div>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {loading ? (
        <p className="text-sm text-muted-foreground">Loading available-space photos…</p>
      ) : spaces.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {spaces.map((space) => (
            <Card key={space.id} className="overflow-hidden">
              <button
                type="button"
                className="group block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => {
                  setSelectedSpace(space);
                  setPhotoIndex(0);
                }}
                aria-label={`View photos of ${space.name}`}
              >
                <img
                  src={space.photos[0].signedUrl}
                  alt={space.photos[0].caption || space.name}
                  className="aspect-[16/10] w-full object-cover transition group-hover:scale-[1.02]"
                />
                <div className="space-y-2 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium">{space.name}</span>
                    <Badge variant="outline">{space.status === "vacant" ? "Vacant" : "Shared"}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {space.branch_name} · {space.category.replaceAll("_", " ")}
                    {space.capacity !== null ? ` · ${space.capacity} people` : ""}
                    {space.area_sqm !== null ? ` · ${space.area_sqm} m²` : ""}
                  </p>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-brand">
                    <Images className="size-3.5" />
                    View {space.photos.length} photo{space.photos.length === 1 ? "" : "s"}
                  </span>
                </div>
              </button>
            </Card>
          ))}
        </div>
      ) : (
        <p className="rounded-md border p-4 text-sm text-muted-foreground">
          No vacant offices or shared spaces with photos are available to view right now.
        </p>
      )}

      <Dialog
        open={Boolean(selectedPhoto)}
        onOpenChange={(open) => {
          if (!open) setSelectedSpace(null);
        }}
      >
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{selectedSpace?.name ?? "Available space"}</DialogTitle>
            <DialogDescription>
              {selectedSpace
                ? `${selectedSpace.branch_name} · ${selectedSpace.category.replaceAll("_", " ")}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {selectedPhoto ? (
            <div className="space-y-3">
              <img
                src={selectedPhoto.signedUrl}
                alt={selectedPhoto.caption || selectedPhoto.source_filename}
                className="max-h-[70vh] w-full rounded-md object-contain"
              />
              <div className="flex items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={photoIndex === 0}
                  onClick={() => setPhotoIndex((index) => Math.max(0, index - 1))}
                >
                  <ChevronLeft className="mr-1 size-4" /> Previous
                </Button>
                <span className="text-xs text-muted-foreground">
                  {photoIndex + 1} of {selectedSpace?.photos.length}
                  {selectedPhoto.caption ? ` · ${selectedPhoto.caption}` : ""}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={photoIndex >= (selectedSpace?.photos.length ?? 1) - 1}
                  onClick={() => setPhotoIndex((index) =>
                    Math.min((selectedSpace?.photos.length ?? 1) - 1, index + 1))}
                >
                  Next <ChevronRight className="ml-1 size-4" />
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
