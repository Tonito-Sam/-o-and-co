import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  type ReactNode,
} from "react";
import {
  ROLES,
  COMMUNITY_MODULES,
  type RoleDef,
  type RoleId,
  type CommunityModuleKey,
  hasBranchManagerPrivileges,
} from "@/lib/mock";
import { getSupabaseClient } from "@/lib/supabase";

type ModuleOverrides = Partial<Record<RoleId, Partial<Record<CommunityModuleKey, boolean>>>>;

type Ctx = {
  role: RoleDef;
  isLoading: boolean;
  isAuthenticated: boolean;
  updateFullName: (name: string) => void;
  roles: RoleDef[];
  showCommunity: boolean;
  setShowCommunity: (v: boolean) => void;
  canSeeRevenue: boolean;
  canSeeInvoiceStatus: boolean;
  /** resolved community module access for current role (with overrides) */
  moduleAccess: Record<CommunityModuleKey, boolean>;
  /** check if any role can access a module (used by Role Settings UI) */
  getRoleAccess: (roleId: RoleId, key: CommunityModuleKey) => boolean;
  setRoleAccess: (roleId: RoleId, key: CommunityModuleKey, value: boolean) => void;
  /** test if a route URL is a community module URL & whether current role can see it */
  canAccessUrl: (url: string) => boolean;
};

const RoleContext = createContext<Ctx | null>(null);
const COMMUNITY_KEY = "woos.ceo.showCommunity";
const OVERRIDES_KEY = "woos.communityOverrides";
const GLOBAL_BRANCH_ROLES = new Set<RoleId>([
  "superadmin",
  "group-admin",
  "group-ceo",
  "finance",
  "procurement",
  "crm-manager",
  "sales-manager",
]);
const FACILITY_ROLES = new Set<RoleId>([
  "superadmin",
  "group-admin",
  "group-ceo",
  "finance",
  "branch-manager",
  "community-manager",
]);

const urlToKey = new Map<string, CommunityModuleKey>(COMMUNITY_MODULES.map((m) => [m.url, m.key]));
const organizationRouteSections: Record<string, string[]> = {
  "/bookings": ["rooms"],
  "/facilities": ["offices", "desks", "rooms", "parking", "equipment"],
  "/community": ["feed"],
  "/events": ["events"],
  "/cafe": ["cafe"],
  "/marketplace": ["marketplace", "shop"],
  "/support": ["support"],
};
const sharedOrganizationRoutes = new Set(["/community", "/cafe", "/marketplace", "/content"]);

export function RoleProvider({ children }: { children: ReactNode }) {
  const [roleId, setRoleId] = useState<RoleId>("member");
  const [assignedRoleIds, setAssignedRoleIds] = useState<RoleId[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userName, setUserName] = useState<string | null>(null);
  const [organizationName, setOrganizationName] = useState<string | null>(null);
  const [organizationBranch, setOrganizationBranch] = useState<string | null>(null);
  const [assignedBranchName, setAssignedBranchName] = useState<string | null>(null);
  const [assignedBranchIds, setAssignedBranchIds] = useState<string[]>([]);
  const [assignedBranchNames, setAssignedBranchNames] = useState<string[]>([]);
  const [hasGlobalBranchAccess, setHasGlobalBranchAccess] = useState(false);
  const [organizationSections, setOrganizationSections] = useState<string[] | null>(null);
  const [showCommunity, setShowCommunity] = useState<boolean>(true);
  const [overrides, setOverrides] = useState<ModuleOverrides>({});

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sc = window.localStorage.getItem(COMMUNITY_KEY);
    if (sc !== null) setShowCommunity(sc === "1");
    const ov = window.localStorage.getItem(OVERRIDES_KEY);
    if (ov) {
      try {
        setOverrides(JSON.parse(ov));
      } catch {
        /* noop */
      }
    }
  }, []);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setIsLoading(false);
      return;
    }

    let active = true;
    let loadedIdentityUserId: string | null = null;
    let authRevision = 0;
    let identityRevision = 0;
    const roleMap: Record<string, RoleId> = {
      superadmin: "superadmin",
      group_admin: "group-admin",
      group_ceo: "group-ceo",
      crm_manager: "crm-manager",
      sales_manager: "sales-manager",
      rosebank_sales: "rosebank-sales",
      branch_manager: "branch-manager",
      branch_receptionist: "branch-receptionist",
      cafe_manager: "cafe-manager",
      community_manager: "community-manager",
      finance: "finance",
      procurement: "procurement",
      tenant_admin: "tenant-admin",
      member: "member",
    };

    const loadIdentity = async (userId: string, email?: string) => {
      const requestRevision = ++identityRevision;
      const isCurrentRequest = () => active && requestRevision === identityRevision;
      const [roleResult, profileResult] = await Promise.all([
        supabase.from("user_roles").select("role,branch_id").eq("user_id", userId),
        supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
      ]);
      if (!isCurrentRequest()) return;

      const { data: membership, error: membershipError } = await supabase
        .from("organization_members")
        .select("organization_id,branch_id,role")
        .eq("user_id", userId)
        .eq("status", "active")
        .maybeSingle();
      if (membershipError)
        console.error("Organization role lookup failed:", membershipError.message);

      const mappedRoles = (roleResult.data ?? [])
        .map(({ role }) => roleMap[role])
        .filter((id): id is RoleId => Boolean(id));
      const activeRoleIds = [...new Set(mappedRoles.filter((id) => id !== "member"))];
      const hasGlobalScope = mappedRoles.some((id) => GLOBAL_BRANCH_ROLES.has(id));
      const rolePriority: RoleId[] = [
        "superadmin",
        "group-admin",
        "group-ceo",
        "crm-manager",
        "procurement",
        "sales-manager",
        "rosebank-sales",
        "cafe-manager",
        "branch-manager",
        "branch-receptionist",
        "community-manager",
        "finance",
        "tenant-admin",
        "member",
      ];
      const platformRole = rolePriority.find((id) => mappedRoles.includes(id));
      const platformRoleRecord = (roleResult.data ?? []).find(
        ({ role }) => roleMap[role] === platformRole,
      );
      let assignedBranch: string | null = null;
      let branchIdsForRole: string[] = [];
      let branchNamesForRole: string[] = [];
      if (hasGlobalScope) {
        const { data: branches, error: branchError } = await supabase
          .from("branches")
          .select("id,name")
          .order("name");
        if (branchError) {
          console.error("Global branch lookup failed:", branchError.message);
        } else {
          branchIdsForRole = (branches ?? []).map((branch) => branch.id);
          branchNamesForRole = (branches ?? []).map((branch) => branch.name);
        }
      } else if (platformRoleRecord?.branch_id) {
        branchIdsForRole = (roleResult.data ?? [])
          .filter((assignment) => roleMap[assignment.role] === platformRole && assignment.branch_id)
          .map((assignment) => assignment.branch_id as string);
        const { data } = await supabase
          .from("branches")
          .select("id,name")
          .in("id", branchIdsForRole);
        branchNamesForRole = (data ?? []).map((branch) => branch.name);
        assignedBranch = branchNamesForRole[0] ?? null;
      }
      if (!isCurrentRequest()) return;
      setAssignedBranchName(assignedBranch);
      setAssignedBranchIds(branchIdsForRole);
      setAssignedBranchNames(branchNamesForRole);
      setHasGlobalBranchAccess(hasGlobalScope);
      const organizationRole: RoleId | undefined =
        membership?.role === "admin"
          ? "organization-admin"
          : membership?.role === "member"
            ? "organization-member"
            : undefined;
      setRoleId(
        platformRole && platformRole !== "member"
          ? platformRole
          : (organizationRole ?? platformRole ?? "member"),
      );
      setAssignedRoleIds(activeRoleIds);
      setUserName(profileResult.data?.full_name?.trim() || email || "Workspace member");

      if (membership) {
        const [organizationResult, branchResult, sectionsResult] = await Promise.all([
          supabase
            .from("organizations")
            .select("name")
            .eq("id", membership.organization_id)
            .maybeSingle(),
          supabase.from("branches").select("name").eq("id", membership.branch_id).maybeSingle(),
          supabase
            .from("branch_sections")
            .select("section_key")
            .eq("branch_id", membership.branch_id)
            .eq("enabled", true),
        ]);
        if (!isCurrentRequest()) return;
        setOrganizationName(organizationResult.data?.name ?? null);
        setOrganizationBranch(branchResult.data?.name ?? null);
        if (sectionsResult.error) {
          console.error(
            "Organization branch sections lookup failed:",
            sectionsResult.error.message,
          );
          setOrganizationSections([]);
        } else {
          setOrganizationSections(
            (sectionsResult.data ?? []).map(({ section_key }) => section_key),
          );
        }
      } else {
        setOrganizationName(null);
        setOrganizationBranch(null);
        setOrganizationSections(null);
      }
      loadedIdentityUserId = userId;
      setIsAuthenticated(true);
      setIsLoading(false);
    };

    const initialAuthRevision = authRevision;
    void supabase.auth.getUser().then(({ data, error }) => {
      if (!active || authRevision !== initialAuthRevision) return;
      if (error || !data.user) {
        setIsAuthenticated(false);
        setRoleId("member");
        setAssignedRoleIds([]);
        setUserName(null);
        setIsLoading(false);
        return;
      }
      void loadIdentity(data.user.id, data.user.email);
    }).catch((error: unknown) => {
      if (!active || authRevision !== initialAuthRevision) return;
      console.error("Authentication identity lookup failed:", error);
      setIsAuthenticated(false);
      setRoleId("member");
      setAssignedRoleIds([]);
      setUserName(null);
      setIsLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      // Session refreshes and same-user sign-in notifications do not require a workspace reload.
      if (event === "TOKEN_REFRESHED") return;
      if (
        (event === "SIGNED_IN" || event === "INITIAL_SESSION") &&
        session?.user.id === loadedIdentityUserId
      ) {
        return;
      }

      authRevision += 1;
      identityRevision += 1;
      loadedIdentityUserId = null;
      setIsLoading(true);
      setIsAuthenticated(false);
      if (!session?.user) {
        loadedIdentityUserId = null;
        setRoleId("member");
        setAssignedRoleIds([]);
        setUserName(null);
        setOrganizationName(null);
        setOrganizationBranch(null);
        setOrganizationSections(null);
        setAssignedBranchName(null);
        setAssignedBranchIds([]);
        setAssignedBranchNames([]);
        setHasGlobalBranchAccess(false);
        setIsLoading(false);
        return;
      }
      const eventRevision = authRevision;
      window.setTimeout(() => {
        if (active && authRevision === eventRevision) {
          void loadIdentity(session.user.id, session.user.email);
        }
      }, 0);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined")
      window.localStorage.setItem(COMMUNITY_KEY, showCommunity ? "1" : "0");
  }, [showCommunity]);

  useEffect(() => {
    if (typeof window !== "undefined")
      window.localStorage.setItem(OVERRIDES_KEY, JSON.stringify(overrides));
  }, [overrides]);

  const roleDefinition =
    ROLES.find((r) => r.id === roleId) ?? ROLES.find((r) => r.id === "member")!;
  const initials = userName
    ?.split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  const isGlobalBranchRole = GLOBAL_BRANCH_ROLES.has(roleDefinition.id) || hasGlobalBranchAccess;
  const effectiveRoleIds = useMemo(
    () => (assignedRoleIds.length ? assignedRoleIds : [roleId]),
    [assignedRoleIds, roleId],
  );
  const effectiveRoleDefinitions = useMemo(
    () =>
      effectiveRoleIds
        .map((id) => ROLES.find((candidate) => candidate.id === id))
        .filter((candidate): candidate is RoleDef => Boolean(candidate)),
    [effectiveRoleIds],
  );
  const role = useMemo(
    () => ({
      ...roleDefinition,
      assignedRoleIds: effectiveRoleIds,
      nav: [...new Set(effectiveRoleDefinitions.flatMap((assignedRole) => assignedRole.nav))],
      ...(effectiveRoleDefinitions.length > 1
        ? {
            title: effectiveRoleDefinitions.map((assignedRole) => assignedRole.title).join(" + "),
            scope: [...new Set(effectiveRoleDefinitions.map((assignedRole) => assignedRole.scope))].join(" · "),
          }
        : {}),
      user: userName ?? roleDefinition.user,
      initials: initials || roleDefinition.initials,
      ...(organizationName
        ? {
            tenant: organizationName,
            scope: isGlobalBranchRole
              ? roleDefinition.scope
              : `${organizationName}${organizationBranch ? ` · ${organizationBranch}` : ""}`,
          }
        : {}),
      ...(organizationBranch && !isGlobalBranchRole
        ? {
            branch: organizationBranch,
            scope: `${organizationName}${organizationBranch ? ` · ${organizationBranch}` : ""}`,
          }
        : {}),
      ...(assignedBranchIds.length
        ? {
            ...(!isGlobalBranchRole && assignedBranchName ? { branch: assignedBranchName } : {}),
            branchIds: assignedBranchIds,
            branchNames: assignedBranchNames,
            ...(hasBranchManagerPrivileges(roleDefinition.id)
              ? {
                  title: `${roleDefinition.id === "community-manager" ? "Community Manager" : "Branch Manager"} · ${assignedBranchNames.join(" + ")}`,
                  scope: `${assignedBranchNames.join(", ")} · Branch management`,
                }
              : {}),
          }
        : {}),
      ...(roleDefinition.id === "cafe-manager" && assignedBranchName
        ? { scope: `${assignedBranchName} Café` }
        : {}),
    }),
    [
      roleDefinition,
      effectiveRoleIds,
      effectiveRoleDefinitions,
      userName,
      initials,
      organizationName,
      organizationBranch,
      isGlobalBranchRole,
      assignedBranchIds,
      assignedBranchName,
      assignedBranchNames,
    ],
  );
  const canSeeRevenue = [
    "superadmin",
    "group-admin",
    "group-ceo",
    "crm-manager",
    "finance",
  ].includes(role.id);
  const canSeeInvoiceStatus = [
    "superadmin",
    "group-admin",
    "group-ceo",
    "finance",
    "branch-manager",
    "tenant-admin",
    "community-manager",
  ].includes(role.id);

  const getRoleAccess = useCallback(
    (rid: RoleId, key: CommunityModuleKey) => {
      const ov = overrides[rid]?.[key];
      if (typeof ov === "boolean") return ov;
      return ROLES.find((r) => r.id === rid)?.communityModules[key] ?? false;
    },
    [overrides],
  );

  const setRoleAccess = useCallback((rid: RoleId, key: CommunityModuleKey, value: boolean) => {
    setOverrides((prev) => ({ ...prev, [rid]: { ...prev[rid], [key]: value } }));
  }, []);

  const moduleAccess = COMMUNITY_MODULES.reduce(
    (acc, m) => {
      acc[m.key] = effectiveRoleIds.some((id) => getRoleAccess(id, m.key));
      return acc;
    },
    {} as Record<CommunityModuleKey, boolean>,
  );

  const canAccessUrl = useCallback(
    (url: string) => {
      const path = url.split("?")[0];
      if (path === "/notifications") return true;
      if (path === "/content") return true;
      if (path === "/facilities") return FACILITY_ROLES.has(role.id) && role.nav.includes(path);
      if (
        ["tenant-admin", "organization-admin", "organization-member"].includes(role.id) &&
        ["/facilities", "/events"].includes(path)
      ) return false;
      if (["/union-station", "/union-station-admin"].includes(path) && hasBranchManagerPrivileges(role.id)) {
        const assignedBranches = role.branchNames?.length
          ? role.branchNames
          : [role.branch ?? ""];
        return (
          role.nav.includes(path) &&
          assignedBranches.some((branch) => branch.trim().toLowerCase() === "kyalami")
        );
      }
      if (!role.nav.includes(path)) return false;
      if (role.id === "organization-admin" || role.id === "organization-member") {
        if (sharedOrganizationRoutes.has(path)) return true;
        const requiredSections = organizationRouteSections[path];
        if (requiredSections) {
          return (organizationSections ?? []).some((section) => requiredSections.includes(section));
        }
      }
      const key = urlToKey.get(path);
      if (!key) return true;
      // Group CEO master switch
      if (role.id === "group-ceo" && !showCommunity) return false;
      return effectiveRoleIds.some((id) => getRoleAccess(id, key));
    },
    [role, showCommunity, getRoleAccess, organizationSections, effectiveRoleIds],
  );

  return (
    <RoleContext.Provider
      value={{
        role,
        isLoading,
        isAuthenticated,
        updateFullName: setUserName,
        roles: ROLES,
        showCommunity,
        setShowCommunity,
        canSeeRevenue,
        canSeeInvoiceStatus,
        moduleAccess,
        getRoleAccess,
        setRoleAccess,
        canAccessUrl,
      }}
    >
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) throw new Error("useRole must be used within RoleProvider");
  return ctx;
}
