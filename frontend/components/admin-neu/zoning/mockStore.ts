import { api } from "@/lib/api";
import type { LocationTreeResponse, SearchLocationsPage } from "@/features/search/types";
import {
  findDistrict,
  findNeighborhood,
  flattenNeighborhoods,
  newId,
  slugify,
  type AdminGovernorate,
  type AdminNeighborhood,
  type AreaDraft,
  type RenameTarget,
} from "./types";

function clone<T>(value: T): T {
  return structuredClone(value);
}

let tree: AdminGovernorate[] = [];
let hydrated = false;

async function fetchGazetteerTree(): Promise<AdminGovernorate[]> {
  const { data: treeRes } = await api.get<{ data: LocationTreeResponse }>(
    "/api/search/locations/tree",
  );
  const govs = treeRes.data.governorates;
  const result: AdminGovernorate[] = [];
  for (const gov of govs) {
    if (gov.isBeirut) {
      result.push({
        id: gov.id,
        name: gov.label.en,
        slug: gov.slug,
        arabicName: gov.label.ar,
        districts: [
          {
            id: "dist:beirut",
            governorateId: gov.id,
            name: "Beirut",
            slug: "beirut",
            origin: "official",
            neighborhoods: gov.neighborhoods.map((n) => ({
              id: n.id,
              districtId: "dist:beirut",
              name: n.label.en,
              slug: n.slug,
              origin: "official",
              listingCount: n.listingCount,
              active: true,
            })),
          },
        ],
      });
      continue;
    }

    const districtEntries = await Promise.all(
      gov.districts.map(async (dist) => {
        const { data: distRes } = await api.get<{ data: SearchLocationsPage }>(
          "/api/search/locations",
          { params: { scope: "filter", districtId: dist.id, limit: 350 } },
        );
        return {
          id: dist.id,
          governorateId: gov.id,
          name: dist.label.en,
          slug: dist.slug,
          origin: "official" as const,
          neighborhoods: distRes.data.items.map((p) => ({
            id: p.id,
            districtId: dist.id,
            name: p.label.en,
            slug: p.slug,
            origin: "official" as const,
            listingCount: p.listingCount ?? 0,
            active: true,
          })),
        };
      }),
    );

    result.push({
      id: gov.id,
      name: gov.label.en,
      slug: gov.slug,
      arabicName: gov.label.ar,
      districts: districtEntries,
    });
  }
  return result;
}

export async function ensureGazetteerStoreLoaded(): Promise<void> {
  if (hydrated && tree.length > 0) return;
  tree = await fetchGazetteerTree();
  hydrated = true;
}

function commit(next: AdminGovernorate[]): void {
  tree = next;
}

export function resetZoningMockStore(): void {
  tree = [];
  hydrated = false;
}

export function listTreeFromStore(): AdminGovernorate[] {
  return clone(tree);
}

function assertAreaSlugFree(slug: string, exceptId?: string): void {
  const hit = flattenNeighborhoods(tree).find(
    (area) => area.slug === slug && area.id !== exceptId,
  );
  if (hit) throw new Error(`Area slug already taken: ${slug}`);
}

export function createCustomAreaInStore(draft: AreaDraft): AdminNeighborhood {
  const dest = findDistrict(tree, draft.districtId);
  if (!dest) throw new Error(`District not found: ${draft.districtId}`);
  const name = draft.name.trim();
  if (name.length < 2) throw new Error("Area name must be at least 2 characters");
  const slug = draft.slug.trim() || slugify(name);
  if (slug.length < 2) throw new Error("Slug must be at least 2 characters");
  assertAreaSlugFree(slug);
  const next: AdminNeighborhood = {
    id: newId("n-custom"),
    districtId: draft.districtId,
    name,
    slug,
    origin: "custom",
    listingCount: 0,
    active: true,
  };
  commit(
    tree.map((gov) => ({
      ...gov,
      districts: gov.districts.map((district) =>
        district.id === draft.districtId
          ? { ...district, neighborhoods: [...district.neighborhoods, next] }
          : district,
      ),
    })),
  );
  const created = findNeighborhood(tree, next.id);
  if (!created) throw new Error("Failed to create area");
  return clone(created.area);
}

export function renameInStore(
  target: RenameTarget,
  name: string,
  slug: string,
): AdminGovernorate[] {
  const trimmed = name.trim();
  if (trimmed.length < 2) throw new Error("Name must be at least 2 characters");
  const nextSlug = slug.trim() || slugify(trimmed);
  if (target.kind === "neighborhood") {
    assertAreaSlugFree(nextSlug, target.id);
  }
  const { kind, id } = target;
  commit(
    tree.map((gov) => {
      if (kind === "governorate" && gov.id === id) {
        return { ...gov, name: trimmed, slug: nextSlug };
      }
      return {
        ...gov,
        districts: gov.districts.map((district) => {
          if (kind === "district" && district.id === id) {
            return { ...district, name: trimmed, slug: nextSlug };
          }
          return {
            ...district,
            neighborhoods: district.neighborhoods.map((area) =>
              kind === "neighborhood" && area.id === id
                ? { ...area, name: trimmed, slug: nextSlug }
                : area,
            ),
          };
        }),
      };
    }),
  );
  return listTreeFromStore();
}

export function reparentInStore(
  areaId: string,
  districtId: string,
): AdminNeighborhood {
  const found = findNeighborhood(tree, areaId);
  if (!found) throw new Error(`Area not found: ${areaId}`);
  const dest = findDistrict(tree, districtId);
  if (!dest) throw new Error(`District not found: ${districtId}`);
  if (found.district.id === districtId) {
    throw new Error("Already in this district");
  }

  commit(
    tree.map((gov) => ({
      ...gov,
      districts: gov.districts.map((district) => {
        if (district.id === found.district.id) {
          return {
            ...district,
            neighborhoods: district.neighborhoods.filter((row) => row.id !== areaId),
          };
        }
        if (district.id === districtId) {
          return {
            ...district,
            neighborhoods: [
              ...district.neighborhoods,
              { ...found.area, districtId },
            ],
          };
        }
        return district;
      }),
    })),
  );
  const moved = findNeighborhood(tree, areaId);
  if (!moved) throw new Error(`Area not found: ${areaId}`);
  return clone(moved.area);
}

export function mergeAreasInStore(
  sourceId: string,
  targetId: string,
): AdminNeighborhood {
  const source = findNeighborhood(tree, sourceId);
  const target = findNeighborhood(tree, targetId);
  if (!source) throw new Error(`Area not found: ${sourceId}`);
  if (!target) throw new Error(`Area not found: ${targetId}`);
  if (sourceId === targetId) throw new Error("Cannot merge an area into itself");

  commit(
    tree.map((gov) => ({
      ...gov,
      districts: gov.districts.map((district) => ({
        ...district,
        neighborhoods: district.neighborhoods
          .filter((row) => row.id !== sourceId)
          .map((row) =>
            row.id === targetId
              ? {
                  ...row,
                  listingCount: row.listingCount + source.area.listingCount,
                }
              : row,
          ),
      })),
    })),
  );
  const next = findNeighborhood(tree, targetId);
  if (!next) throw new Error(`Area not found: ${targetId}`);
  return clone(next.area);
}

export function deactivateAreaInStore(areaId: string): AdminNeighborhood {
  const found = findNeighborhood(tree, areaId);
  if (!found) throw new Error(`Area not found: ${areaId}`);
  if (found.area.origin !== "custom") {
    throw new Error("Only custom areas can be deactivated");
  }
  if (!found.area.active) throw new Error("Area already inactive");

  commit(
    tree.map((gov) => ({
      ...gov,
      districts: gov.districts.map((district) => ({
        ...district,
        neighborhoods: district.neighborhoods.map((area) =>
          area.id === areaId ? { ...area, active: false } : area,
        ),
      })),
    })),
  );
  const next = findNeighborhood(tree, areaId);
  if (!next) throw new Error(`Area not found: ${areaId}`);
  return clone(next.area);
}

export function activateAreaInStore(areaId: string): AdminNeighborhood {
  const found = findNeighborhood(tree, areaId);
  if (!found) throw new Error(`Area not found: ${areaId}`);
  if (found.area.origin !== "custom") {
    throw new Error("Only custom areas can be reactivated");
  }
  if (found.area.active) throw new Error("Area already active");

  commit(
    tree.map((gov) => ({
      ...gov,
      districts: gov.districts.map((district) => ({
        ...district,
        neighborhoods: district.neighborhoods.map((area) =>
          area.id === areaId ? { ...area, active: true } : area,
        ),
      })),
    })),
  );
  const next = findNeighborhood(tree, areaId);
  if (!next) throw new Error(`Area not found: ${areaId}`);
  return clone(next.area);
}
