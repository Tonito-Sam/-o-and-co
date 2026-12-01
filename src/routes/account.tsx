import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  CalendarDays,
  Check,
  Copy,
  KeyRound,
  LoaderCircle,
  RefreshCw,
  Share2,
  Trash2,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRole } from "@/lib/role-context";
import { getSupabaseClient } from "@/lib/supabase";

export const Route = createFileRoute("/account")({
  head: () => ({ meta: [{ title: "Account — Office & Co WorkspaceOS" }] }),
  component: Account,
});

type OrganizationMembership = {
  organization_id: string;
  branch_id: string;
  role: "admin" | "member";
};

type BranchOption = { id: string; name: string };
type OrganizationOption = { id: string; name: string; normalized_name: string };
type VenueRequest = {
  id: string;
  reference: string | null;
  event_type: string;
  event_date: string;
  status: string;
  cancelled_at: string | null;
};

function Account() {
  const { role, updateFullName } = useRole();
  const isPlatformStaff = [
    "superadmin",
    "group-admin",
    "group-ceo",
    "sales-manager",
    "rosebank-sales",
    "branch-manager",
    "cafe-manager",
    "community-manager",
    "finance",
  ].includes(role.id);
  const canSelectGlobalWide = [
    "superadmin",
    "group-admin",
    "group-ceo",
    "crm-manager",
    "sales-manager",
    "finance",
  ].includes(role.id);
  const [fullName, setFullName] = useState(role.user);
  const [email, setEmail] = useState("");
  const [workBranchId, setWorkBranchId] = useState("");
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [organizations, setOrganizations] = useState<OrganizationOption[]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const [savedOrganizationId, setSavedOrganizationId] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [branchName, setBranchName] = useState("");
  const [teamSize, setTeamSize] = useState("");
  const [savedTeamSize, setSavedTeamSize] = useState("");
  const [membershipRole, setMembershipRole] = useState<"admin" | "member" | null>(null);
  const [inviteCode, setInviteCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [updatingProfile, setUpdatingProfile] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [venueRequests, setVenueRequests] = useState<VenueRequest[]>([]);
  const [cancellingRequestId, setCancellingRequestId] = useState("");
  const [requestingDeletion, setRequestingDeletion] = useState(false);
  const [deletionRequestSent, setDeletionRequestSent] = useState(false);

  const loadAccount = useCallback(async () => {
    setLoadError("");
    const supabase = getSupabaseClient();
    if (!supabase) {
      setLoadError("Authentication is not configured.");
      setLoading(false);
      return;
    }

    const { data: userResult, error: userError } = await supabase.auth.getUser();
    if (userError || !userResult.user) {
      setLoadError(userError?.message || "Sign in to view your account.");
      setLoading(false);
      return;
    }
    setEmail(userResult.user.email ?? "");
    const [profileResult, branchesResult, venueRequestsResult] = await Promise.all([
      supabase
        .from("profiles")
        .select("full_name,work_branch_id")
        .eq("id", userResult.user.id)
        .maybeSingle(),
      supabase.from("branches").select("id,name").eq("status", "live").order("name"),
      supabase
        .from("union_station_requests")
        .select("id,reference,event_type,event_date,status,cancelled_at")
        .eq("submitted_by", userResult.user.id)
        .gte("event_date", new Date().toISOString().slice(0, 10))
        .order("event_date")
        .limit(100),
    ]);
    if (profileResult.error) setLoadError(profileResult.error.message);
    if (branchesResult.error) setLoadError(branchesResult.error.message);
    if (venueRequestsResult.error) setLoadError(venueRequestsResult.error.message);
    const profile = profileResult.data;
    setBranches((branchesResult.data ?? []) as BranchOption[]);
    setVenueRequests((venueRequestsResult.data ?? []) as VenueRequest[]);
    setWorkBranchId(profile?.work_branch_id ?? (canSelectGlobalWide ? "global-wide" : ""));
    if (isPlatformStaff) {
      const { data, error } = await supabase
        .from("organizations")
        .select("id,name,normalized_name")
        .order("name");
      if (error) setLoadError(error.message);
      const availableOrganizations = (data ?? []) as OrganizationOption[];
      setOrganizations(
        ["group-ceo", "superadmin"].includes(role.id)
          ? availableOrganizations
          : availableOrganizations.filter((organization) => organization.normalized_name === "office & co"),
      );
    }
    const savedName = profile?.full_name?.trim() || role.user;
    setFullName(savedName);
    updateFullName(savedName);

    const { data: membership, error: membershipError } = await supabase
      .from("organization_members")
      .select("organization_id,branch_id,role")
      .eq("user_id", userResult.user.id)
      .eq("status", "active")
      .maybeSingle();
    if (membershipError) {
      setLoadError(membershipError.message);
      setLoading(false);
      return;
    }

    if (membership) {
      const member = membership as OrganizationMembership;
      setOrganizationId(member.organization_id);
      setSavedOrganizationId(member.organization_id);
      setMembershipRole(member.role);
      const [organizationResult, branchResult, inviteResult] = await Promise.all([
        supabase
          .from("organizations")
          .select("name,team_size")
          .eq("id", member.organization_id)
          .maybeSingle(),
        supabase.from("branches").select("name").eq("id", member.branch_id).maybeSingle(),
        supabase.rpc("get_organization_invite_code"),
      ]);
      if (organizationResult.error) setLoadError(organizationResult.error.message);
      if (branchResult.error) setLoadError(branchResult.error.message);
      if (inviteResult.error) setLoadError(inviteResult.error.message);
      setOrganizationName(organizationResult.data?.name ?? "");
      const savedTeamSizeValue =
        organizationResult.data?.team_size == null ? "" : String(organizationResult.data.team_size);
      setTeamSize(savedTeamSizeValue);
      setSavedTeamSize(savedTeamSizeValue);
      setBranchName(branchResult.data?.name ?? "");
      setInviteCode(typeof inviteResult.data === "string" ? inviteResult.data : "");
    } else {
      setOrganizationId("");
      setSavedOrganizationId("");
      setOrganizationName("");
      setMembershipRole(null);
    }
    setLoading(false);
  }, [canSelectGlobalWide, role.id, role.user, updateFullName]);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  const saveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedName = fullName.trim().replace(/\s+/g, " ");
    if (normalizedName.length < 2) {
      toast.error("Enter your full name.");
      return;
    }
    if (isPlatformStaff && !workBranchId) {
      toast.error("Choose your work location.");
      return;
    }
    if (isPlatformStaff && role.id !== "superadmin" && !organizations.some((organization) => organization.id === organizationId)) {
      toast.error("Choose an available organization.");
      return;
    }
    const normalizedTeamSize = teamSize.trim();
    const teamSizeValue = Number(normalizedTeamSize);
    if (
      membershipRole === "admin" &&
      normalizedTeamSize !== savedTeamSize &&
      normalizedTeamSize &&
      (!Number.isInteger(teamSizeValue) || teamSizeValue < 1 || teamSizeValue > 100000)
    ) {
      toast.error("Enter a team size between 1 and 100000.");
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const { data: userResult, error: userError } = await supabase.auth.getUser();
    if (userError || !userResult.user) {
      toast.error(userError?.message || "Sign in to update your profile.");
      return;
    }
    setUpdatingProfile(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: normalizedName,
        ...(isPlatformStaff ? { work_branch_id: workBranchId === "global-wide" ? null : workBranchId } : {}),
      })
      .eq("id", userResult.user.id);
    if (error) {
      setUpdatingProfile(false);
      toast.error(error.message);
      return;
    }
    setFullName(normalizedName);
    updateFullName(normalizedName);
    if (membershipRole === "admin" && normalizedTeamSize && normalizedTeamSize !== savedTeamSize) {
      const { error: teamSizeError } = await supabase.rpc("update_organization_team_size", {
        p_team_size: teamSizeValue,
      });
      if (teamSizeError) {
        setUpdatingProfile(false);
        toast.error(`Your name was saved, but team size was not: ${teamSizeError.message}`);
        return;
      }
      setTeamSize(String(teamSizeValue));
      setSavedTeamSize(String(teamSizeValue));
    }
    if (isPlatformStaff && organizationId !== savedOrganizationId) {
      const { error: organizationError } = await supabase.rpc("set_staff_organization", {
        p_organization_id: organizationId,
      });
      if (organizationError) {
        setUpdatingProfile(false);
        toast.error(`Your profile was saved, but organization was not: ${organizationError.message}`);
        return;
      }
      await loadAccount();
    }
    setUpdatingProfile(false);
    toast.success("Profile updated.");
  };

  const changePassword = async () => {
    if (newPassword.length < 8) {
      toast.error("Use at least 8 characters for your new password.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords don't match.");
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      toast.error("Authentication is not configured.");
      return;
    }

    setUpdatingPassword(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setUpdatingPassword(false);
    if (error) {
      toast.error(error.message);
      return;
    }

    setNewPassword("");
    setConfirmPassword("");
    toast.success("Password updated.");
  };

  const createInviteCode = async (rotate = false) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    if (rotate && !window.confirm("The current invite code will stop working. Continue?")) return;
    setWorking(true);
    setLoadError("");
    const { data, error } = await supabase.rpc(
      rotate ? "rotate_organization_invite_code" : "create_organization_invite",
    );
    setWorking(false);
    if (error) {
      setLoadError(error.message);
      toast.error(error.message);
      return;
    }
    setInviteCode(String(data));
    toast.success(rotate ? "Invite code rotated." : "Invite code created.");
  };

  const copyInviteCode = async () => {
    try {
      await navigator.clipboard.writeText(inviteCode);
      toast.success("Organization invite code copied.");
    } catch {
      toast.error("Could not access the clipboard. Select and copy the code instead.");
    }
  };

  const shareInviteCode = async () => {
    const shareText = `Join ${organizationName} on Office & Co WorkspaceOS with invite code: ${inviteCode}`;
    if (!navigator.share) {
      await copyInviteCode();
      return;
    }
    try {
      await navigator.share({ title: `${organizationName} invite`, text: shareText });
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") {
        toast.error("Could not open the share dialog.");
      }
    }
  };

  const cancelVenueRequest = async (request: VenueRequest) => {
    const reference = request.reference || request.event_type;
    if (
      !window.confirm(
        `Cancel the future Union Station request ${reference}? This cannot be undone. Invoiced or confirmed arrangements must be handled by the venue team; cancellation does not automatically issue a refund.`,
      )
    )
      return;
    const supabase = getSupabaseClient();
    if (!supabase) {
      toast.error("The venue booking service is unavailable.");
      return;
    }
    setCancellingRequestId(request.id);
    const { error } = await supabase.rpc("cancel_own_union_station_request", {
      p_request_id: request.id,
    });
    setCancellingRequestId("");
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Venue request ${reference} cancelled.`);
    await loadAccount();
  };

  const requestAccountDeletion = async () => {
    if (
      !window.confirm(
        "Submit an account deletion request for Office & Co to review? This will not immediately delete your account or sign you out. Some billing, booking, legal, or shared organization records may need to be retained.",
      )
    )
      return;
    const supabase = getSupabaseClient();
    if (!supabase) {
      toast.error("Account services are unavailable.");
      return;
    }
    setRequestingDeletion(true);
    const { error } = await supabase.rpc("request_account_deletion");
    setRequestingDeletion(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setDeletionRequestSent(true);
    toast.success("Account deletion request submitted for review.");
  };

  const isOrganizationMember = membershipRole !== null;
  const isOrganizationAdmin = membershipRole === "admin";
  const isOfficeCoOrganization = organizationName.trim().toLowerCase() === "office & co";

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="WorkspaceOS · Account"
        title="Your account"
        description="Manage your profile, organization membership, and team access."
      />

      {loadError && (
        <p
          role="alert"
          className="mb-4 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {loadError}
        </p>
      )}

      <Card className="overflow-hidden border-border/80 bg-card/95 shadow-lg shadow-primary/5">
        <form onSubmit={saveProfile}>
          <section className="border-b p-5 md:p-7">
            <h2 className="mb-5 flex items-center gap-2 text-sm font-semibold">
              <UserRound className="size-4 text-muted-foreground" />
              Profile
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="account-full-name">Full name</Label>
                <Input
                  id="account-full-name"
                  autoComplete="name"
                  required
                  maxLength={160}
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="account-email">Work email</Label>
                <Input id="account-email" value={email} readOnly />
              </div>
            </div>
            {isPlatformStaff && (
              <div className="mt-4 max-w-md space-y-2">
                <Label htmlFor="account-work-location">Work location</Label>
                <Select
                  value={workBranchId || "unassigned"}
                  onValueChange={(value) => setWorkBranchId(value === "unassigned" ? "" : value)}
                >
                  <SelectTrigger id="account-work-location">
                    <SelectValue placeholder="Choose your work location" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">Choose a location</SelectItem>
                    {canSelectGlobalWide && <SelectItem value="global-wide">Global-wide (all locations)</SelectItem>}
                    {branches.map((branch) => (
                      <SelectItem key={branch.id} value={branch.id}>{branch.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Sets your default café location. This does not change your role permissions.
                </p>
                <div className="space-y-2 pt-2">
                  <Label htmlFor="account-organization">
                    Organization{role.id === "superadmin" ? " (optional)" : ""}
                  </Label>
                  <Select
                    value={organizationId || "unassigned"}
                    onValueChange={(value) => setOrganizationId(value === "unassigned" ? "" : value)}
                  >
                    <SelectTrigger id="account-organization">
                      <SelectValue placeholder="Choose an organization" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unassigned">Choose an organization</SelectItem>
                      {organizations.map((organization) => (
                        <SelectItem key={organization.id} value={organization.id}>
                          {organization.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    {["group-ceo", "superadmin"].includes(role.id)
                      ? "Select from registered organizations."
                      : "Your staff organization is Office & Co; tenant organizations are not shown."}
                  </p>
                </div>
              </div>
            )}
            <p className="mt-3 text-xs text-muted-foreground">{role.title}</p>
          </section>

          {loading ? (
            <div className="flex items-center gap-2 p-5 text-sm text-muted-foreground md:p-7">
              <LoaderCircle className="size-4 animate-spin" />
              Loading account…
            </div>
          ) : isOrganizationMember ? (
            <section className="border-b p-5 md:p-7">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
                <Building2 className="size-4 text-muted-foreground" />
                Organization
              </h2>
              <dl className="mb-6 grid gap-4 sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-muted-foreground">Organization</dt>
                  <dd className="mt-1 text-sm font-medium">{organizationName || "Organization"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Membership</dt>
                  <dd className="mt-1 text-sm font-medium">
                    {isOrganizationAdmin ? "Organization Admin" : "Organization Member"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Office & Co branch</dt>
                  <dd className="mt-1 text-sm font-medium">{branchName || "Not available"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Team size</dt>
                  <dd className="mt-1 text-sm font-medium">
                    {teamSize ? `${teamSize} people` : "Not set"}
                  </dd>
                </div>
              </dl>

              {isOrganizationAdmin && (
                <div className="mb-6 max-w-xl border-t pt-5">
                  <div className="space-y-2">
                    <Label htmlFor="organization-team-size">Organization team size</Label>
                    <Input
                      id="organization-team-size"
                      type="number"
                      min={1}
                      max={100000}
                      step={1}
                      inputMode="numeric"
                      value={teamSize}
                      onChange={(event) => setTeamSize(event.target.value)}
                      placeholder="Number of members"
                      required
                    />
                  </div>
                </div>
              )}

              <div className="max-w-xl border-t pt-5">
                <div className="mb-2 flex items-center gap-2">
                  <KeyRound className="size-4 text-muted-foreground" />
                  <h3 className="text-sm font-semibold">
                    {isOfficeCoOrganization ? "Office & Co membership" : "Organization invite code"}
                  </h3>
                </div>
                <p className="mb-4 text-sm text-muted-foreground">
                  {isOfficeCoOrganization
                    ? "Accounts using an @officeandco.co.za email address are assigned automatically. No invite code is needed."
                    : "All organization members can view and share this reusable code. It expires after one year; an organization admin can rotate it at any time."}
                </p>
                {isOfficeCoOrganization ? null : inviteCode ? (
                  <>
                    <div className="flex gap-2">
                      <Input
                        readOnly
                        value={inviteCode}
                        aria-label="Organization invite code"
                        className="font-mono tracking-widest"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => void copyInviteCode()}
                        aria-label="Copy invite code"
                        title="Copy invite code"
                      >
                        <Copy className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => void shareInviteCode()}
                        aria-label="Share invite code"
                        title="Share invite code"
                      >
                        <Share2 className="size-4" />
                      </Button>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                        <Check className="size-3.5" />
                        Active
                      </span>
                      {isOrganizationAdmin && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => void createInviteCode(true)}
                          disabled={working}
                          className="gap-1.5"
                        >
                          <RefreshCw className="size-3.5" />
                          Rotate code
                        </Button>
                      )}
                    </div>
                  </>
                ) : isOrganizationAdmin ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void createInviteCode()}
                    disabled={working}
                    className="gap-2"
                  >
                    {working ? (
                      <LoaderCircle className="size-4 animate-spin" />
                    ) : (
                      <KeyRound className="size-4" />
                    )}
                    Create member invite code
                  </Button>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No active invite code is available. Ask your organization admin to create one.
                  </p>
                )}
              </div>
            </section>
          ) : (
            <section className="border-b p-5 md:p-7">
              <p className="text-sm text-muted-foreground">
                This account is not associated with an organization.
              </p>
            </section>
          )}

          <section className="border-b p-5 md:p-7">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <KeyRound className="size-4 text-muted-foreground" />
              Change password
            </h2>
            <div className="grid max-w-xl gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="account-new-password">New password</Label>
                <Input
                  id="account-new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="account-confirm-password">Confirm new password</Label>
                <Input
                  id="account-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </div>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Use at least 8 characters.</p>
            <Button
              type="button"
              variant="outline"
              className="mt-4"
              onClick={() => void changePassword()}
              disabled={updatingPassword || loading || !newPassword || !confirmPassword}
            >
              {updatingPassword ? "Updating password…" : "Update password"}
            </Button>
          </section>

          <section className="border-b p-5 md:p-7">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <CalendarDays className="size-4 text-muted-foreground" />
              Union Station venue requests
            </h2>
            <p className="mb-4 max-w-2xl text-sm text-muted-foreground">
              You can cancel future requests while they are submitted, in review, or quoted.
              Invoiced or confirmed arrangements must be handled by the venue team; refunds and fees
              follow the applicable agreement.
            </p>
            {venueRequests.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No future venue requests are linked to this account.
              </p>
            ) : (
              <ul className="max-w-2xl divide-y rounded-md border">
                {venueRequests.map((request) => {
                  const canCancel =
                    !request.cancelled_at &&
                    ["submitted", "in_review", "quoted"].includes(request.status);
                  const needsOffice =
                    !request.cancelled_at &&
                    ["invoiced", "approved", "confirmed"].includes(request.status);
                  return (
                    <li
                      key={request.id}
                      className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="text-sm font-medium">
                          {request.reference || request.event_type}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {request.event_type} · {request.event_date} ·{" "}
                          {request.cancelled_at ? "Cancelled" : request.status.replace(/_/g, " ")}
                        </p>
                      </div>
                      {canCancel ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void cancelVenueRequest(request)}
                          disabled={cancellingRequestId === request.id}
                        >
                          {cancellingRequestId === request.id ? "Cancelling…" : "Cancel request"}
                        </Button>
                      ) : needsOffice ? (
                        <a
                          className="text-sm font-medium text-brand underline"
                          href={`mailto:info@officeandco.co.za?subject=${encodeURIComponent(`Cancel venue request ${request.reference || request.event_type}`)}`}
                        >
                          Contact the venue team
                        </a>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="border-b p-5 md:p-7">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <Trash2 className="size-4 text-muted-foreground" />
              Account deletion
            </h2>
            <p className="mb-4 max-w-2xl text-sm text-muted-foreground">
              Submit a request for Office &amp; Co to review. Your account remains active until it
              is processed. Records required for legal, billing, security, or other users’
              organization history may be retained or de-identified.
            </p>
            {deletionRequestSent && (
              <p className="mb-3 text-sm text-emerald-700" role="status">
                Your request is in the support queue. You can follow up from the{" "}
                <a href="/support" className="underline">
                  Support page
                </a>
                .
              </p>
            )}
            <Button
              type="button"
              variant="destructive"
              onClick={() => void requestAccountDeletion()}
              disabled={requestingDeletion || loading}
            >
              {requestingDeletion ? "Submitting request…" : "Request account deletion"}
            </Button>
          </section>

          <div className="flex flex-col gap-3 bg-muted/20 p-5 sm:flex-row sm:items-center sm:justify-between md:px-7">
            <p className="text-xs text-muted-foreground">
              Update your profile and work location.
            </p>
            <Button type="submit" disabled={updatingProfile || loading} className="sm:min-w-40">
              {updatingProfile ? "Updating…" : "Update profile"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
