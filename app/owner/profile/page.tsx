"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import {
  User,
  Building2,
  Phone,
  ShieldCheck,
  Landmark,
  Upload,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Lock,
  MapPin,
  Plus,
  X,
  Info,
  ChevronRight,
  ShieldAlert,
  Clock,
  Sparkles,
  Eye,
  EyeOff,
  RefreshCw,
  ArrowLeft,
} from "lucide-react";

interface BankAccountDetails {
  id: string;
  accountHolderName: string;
  bankName: string;
  maskedAccountNumber: string;
  accountNumberLast4: string;
  ifscCode: string;
  accountVersion: number;
  accountStatus: string;
  mobileAuthorization: {
    verified: boolean;
    authorizedAt: string;
    maskedPhone: string;
  };
  bankVerification: {
    status: string;
    provider: string;
    nameAtBank?: string;
    verifiedAt?: string;
    remarks?: string;
  };
  createdAt: string;
  updatedAt: string;
}

interface BankAccountState {
  hasSavedAccount: boolean;
  bankAccount: BankAccountDetails | null;
  ownerPhone: string;
  rawPhoneAvailable: boolean;
  isPhoneVerified: boolean;
  providers: {
    sms: { isConfigured: boolean; provider: string };
    bankVerification: { isConfigured: boolean; provider: string; env: string };
  };
}

interface ProfileData {
  id: string;
  ownerId: string;
  ownerName: string;
  fullName: string;
  email: string;
  phone: string;
  maskedPhone: string;
  secondaryPhone?: string;
  languages: string[];
  profileImage: string;
  businessName: string;
  businessType: string;
  verified: boolean;
  kycStatus: string;
  role: string;
  active: boolean;
  completionPercentage: number;
  completionBreakdown: {
    fullName: boolean;
    email: boolean;
    phone: boolean;
    photo: boolean;
    languages: boolean;
    propertyAddress: boolean | "not_applicable";
    propertyContact: boolean | "not_applicable";
    kycReady: boolean;
    bankReady: boolean;
  };
  hasProperties: boolean;
  propertiesCount: number;
}

interface PropertyItem {
  id: string;
  name: string;
  propertyType: string;
  collection: "ownerproperties" | "hotels" | "homestays";
  status: string;
  image: string;
  address: {
    address: string;
    addressLine2: string;
    landmark: string;
    city: string;
    state: string;
    pincode: string;
    location: string;
    mapUrl: string;
    coordinates?: { lat?: number | null; lng?: number | null };
  };
  contactPerson: {
    name: string;
    designation: string;
    phone: string;
    secondaryPhone: string;
    email: string;
  };
}

interface KycDocumentStatusInfo {
  documentType: "pan" | "aadhaar";
  name: string;
  status: string;
  maskedIdentifier: string | null;
  verifiedAt: string | null;
  retryAllowed: boolean;
  errorInfo?: string | null;
}

interface KycStatusData {
  isConfigured: boolean;
  overallStatus: "NOT_STARTED" | "CONFIG_REQUIRED" | "PENDING" | "PARTIALLY_VERIFIED" | "VERIFIED" | "ACTION_REQUIRED";
  verifiedCount: number;
  totalDocuments: number;
  lastVerificationDate: string | null;
  documents: {
    pan: KycDocumentStatusInfo;
    aadhaar: KycDocumentStatusInfo;
  };
  canInitiate: boolean;
}

const POPULAR_LANGUAGES = [
  "Hindi",
  "English",
  "Punjabi",
  "Garhwali",
  "Kumaoni",
  "Bengali",
  "Gujarati",
  "Marathi",
  "Urdu",
  "Tamil",
  "Telugu",
  "Kannada",
  "Malayalam",
  "Nepali",
];

export default function OwnerProfilePage() {
  const [activeTab, setActiveTab] = useState<
    "personal" | "address" | "contact" | "kyc" | "bank"
  >("personal");

  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>("");
  const [loading, setLoading] = useState(true);

  // Tab 1: Personal Details Form State
  const [fullName, setFullName] = useState("");
  const [secondaryPhone, setSecondaryPhone] = useState("");
  const [languages, setLanguages] = useState<string[]>([]);
  const [customLanguage, setCustomLanguage] = useState("");
  const [personalSaving, setPersonalSaving] = useState(false);
  const [personalSavedSuccess, setPersonalSavedSuccess] = useState(false);
  const [personalError, setPersonalError] = useState("");
  const [hasUnsavedPersonal, setHasUnsavedPersonal] = useState(false);

  // Profile Image Upload State
  const [imageUploading, setImageUploading] = useState(false);
  const [imageError, setImageError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Tab 2: Property Address Form State
  const [addressData, setAddressData] = useState({
    address: "",
    addressLine2: "",
    landmark: "",
    city: "",
    state: "",
    pincode: "",
    location: "",
    mapUrl: "",
  });
  const [addressSaving, setAddressSaving] = useState(false);
  const [addressSavedSuccess, setAddressSavedSuccess] = useState(false);
  const [addressError, setAddressError] = useState("");

  // Tab 3: Contact Person Form State
  const [contactData, setContactData] = useState({
    name: "",
    designation: "Property Manager",
    phone: "",
    secondaryPhone: "",
    email: "",
  });
  const [contactSaving, setContactSaving] = useState(false);
  const [contactSavedSuccess, setContactSavedSuccess] = useState(false);
  const [contactError, setContactError] = useState("");

  // Tab 4: KYC Verification State
  const [kycData, setKycData] = useState<KycStatusData | null>(null);
  const [kycLoading, setKycLoading] = useState(false);
  const [kycInitiatingDoc, setKycInitiatingDoc] = useState<"pan" | "aadhaar" | null>(null);
  const [kycError, setKycError] = useState("");
  const [kycSuccessMsg, setKycSuccessMsg] = useState("");

  // Tab 5: Bank Account State
  const [bankData, setBankData] = useState<BankAccountState | null>(null);
  const [bankStage, setBankStage] = useState<"SUMMARY" | "FORM" | "OTP">("SUMMARY");
  const [bankHolderName, setBankHolderName] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [bankConfirmAccountNumber, setBankConfirmAccountNumber] = useState("");
  const [bankIfsc, setBankIfsc] = useState("");
  const [showAccountNumber, setShowAccountNumber] = useState(false);
  const [showConfirmAccountNumber, setShowConfirmAccountNumber] = useState(false);

  // OTP Challenge State
  const [bankOtp, setBankOtp] = useState("");
  const [bankChallengeId, setBankChallengeId] = useState("");
  const [bankOtpLoading, setBankOtpLoading] = useState(false);
  const [otpExpirySeconds, setOtpExpirySeconds] = useState(300);
  const [resendCooldownSeconds, setResendCooldownSeconds] = useState(0);
  const [remainingOtpAttempts, setRemainingOtpAttempts] = useState(3);
  const [bankError, setBankError] = useState("");
  const [bankSuccessMsg, setBankSuccessMsg] = useState("");
  const [verifyingOwnership, setVerifyingOwnership] = useState(false);
  const [ownershipResultMsg, setOwnershipResultMsg] = useState("");

  // Copy Owner ID state
  const [copiedId, setCopiedId] = useState(false);

  // Helper to ensure Authorization header is always attached from localStorage
  const getOwnerAuthHeaders = (extra?: Record<string, string>): Record<string, string> => {
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("ownerToken") || localStorage.getItem("token")
        : null;
    const headers: Record<string, string> = { ...extra };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    return headers;
  };

  // OTP Timers
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (bankStage === "OTP" && otpExpirySeconds > 0) {
      timer = setInterval(() => {
        setOtpExpirySeconds((prev) => Math.max(0, prev - 1));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [bankStage, otpExpirySeconds]);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (resendCooldownSeconds > 0) {
      timer = setInterval(() => {
        setResendCooldownSeconds((prev) => Math.max(0, prev - 1));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [resendCooldownSeconds]);

  // Initial Data Fetch
  useEffect(() => {
    // Immediate fallback hydration from cached session to prevent blank state flash
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("owner") || localStorage.getItem("user");
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          const cachedName = parsed.ownerName || parsed.name || "";
          if (cachedName) setFullName(cachedName);
          setProfile((prev) => prev || {
            id: parsed._id || parsed.id || "",
            ownerId: parsed.ownerId || (parsed._id ? String(parsed._id).substring(String(parsed._id).length - 8).toUpperCase() : "YE-OWNER"),
            ownerName: cachedName || "Property Owner",
            fullName: cachedName || "Property Owner",
            email: parsed.email || "",
            phone: parsed.phone || parsed.mobile || "",
            maskedPhone: parsed.phone ? parsed.phone.replace(/(\d{2})\d{6}(\d{2})/, "$1******$2") : "",
            languages: parsed.languages || [],
            profileImage: parsed.profileImage || parsed.avatar || "",
            businessName: parsed.businessName || "Yatra Expertz Host",
            businessType: parsed.businessType || "hotel",
            verified: Boolean(parsed.verified || parsed.isVerified),
            kycStatus: parsed.kycStatus || "pending",
            role: "owner",
            active: true,
            completionPercentage: 0,
            completionBreakdown: {
              fullName: Boolean(cachedName),
              email: Boolean(parsed.email),
              phone: Boolean(parsed.phone || parsed.mobile),
              photo: Boolean(parsed.profileImage || parsed.avatar),
              languages: Boolean(parsed.languages?.length),
              propertyAddress: false,
              propertyContact: false,
              kycReady: false,
              bankReady: false,
            },
            hasProperties: false,
            propertiesCount: 0,
          });
        } catch (e) {
          console.error("Cached profile parse error:", e);
        }
      }
    }

    async function loadData() {
      setLoading(true);
      try {
        const headers = getOwnerAuthHeaders();
        const [profRes, propsRes, kycRes, bankRes] = await Promise.all([
          fetch("/api/owner/profile", { headers, credentials: "include" }),
          fetch("/api/owner/profile/properties", { headers, credentials: "include" }),
          fetch("/api/owner/kyc/status", { headers, credentials: "include" }),
          fetch("/api/owner/bank-account", { headers, credentials: "include" }),
        ]);

        if (profRes.ok) {
          const profData: ProfileData = await profRes.json();
          setProfile(profData);
          setFullName(profData.fullName || profData.ownerName || "");
          setSecondaryPhone(profData.secondaryPhone || "");
          setLanguages(profData.languages || []);
        } else if (profRes.status === 401) {
          setPersonalError("Session expired or unauthorized. Please log in again to update your profile.");
        }

        if (kycRes.ok) {
          const kycJson: KycStatusData = await kycRes.json();
          setKycData(kycJson);
        }

        if (bankRes.ok) {
          const bData: BankAccountState = await bankRes.json();
          setBankData(bData);
          if (bData.hasSavedAccount) {
            setBankStage("SUMMARY");
          } else {
            setBankStage("FORM");
          }
        }

        // Check for redirect query params (e.g. from DigiLocker callback)
        if (typeof window !== "undefined") {
          const urlParams = new URLSearchParams(window.location.search);
          const tabParam = urlParams.get("tab");
          if (tabParam === "kyc" || tabParam === "personal" || tabParam === "address" || tabParam === "contact" || tabParam === "bank") {
            setActiveTab(tabParam);
          }
          const statusParam = urlParams.get("status");
          const errorParam = urlParams.get("error");
          const docTypeParam = urlParams.get("docType");

          if (statusParam === "verified") {
            setKycSuccessMsg(`Document ${docTypeParam ? docTypeParam.toUpperCase() : ""} has been successfully verified through DigiLocker!`);
          } else if (statusParam === "review_required") {
            setKycError("Document was retrieved but name variation requires administrative review.");
          } else if (errorParam) {
            setKycError(`DigiLocker verification failed: ${errorParam}`);
          }
        }

        if (propsRes.ok) {
          const propsJson = await propsRes.json();
          const list: PropertyItem[] = propsJson.properties || [];
          setProperties(list);
          if (list.length > 0) {
            const first = list[0];
            setSelectedPropertyId(first.id);
            setAddressData({
              address: first.address.address || "",
              addressLine2: first.address.addressLine2 || "",
              landmark: first.address.landmark || "",
              city: first.address.city || "",
              state: first.address.state || "",
              pincode: first.address.pincode || "",
              location: first.address.location || "",
              mapUrl: first.address.mapUrl || "",
            });
            setContactData({
              name: first.contactPerson.name || "",
              designation: first.contactPerson.designation || "Property Manager",
              phone: first.contactPerson.phone || "",
              secondaryPhone: first.contactPerson.secondaryPhone || "",
              email: first.contactPerson.email || "",
            });
          }
        }
      } catch (err: unknown) {
        console.error("Failed to load profile data:", err);
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  // Sync address & contact form when selected property changes
  const handlePropertyChange = (propId: string) => {
    setSelectedPropertyId(propId);
    setAddressSavedSuccess(false);
    setAddressError("");
    setContactSavedSuccess(false);
    setContactError("");

    const prop = properties.find((p) => p.id === propId);
    if (prop) {
      setAddressData({
        address: prop.address.address || "",
        addressLine2: prop.address.addressLine2 || "",
        landmark: prop.address.landmark || "",
        city: prop.address.city || "",
        state: prop.address.state || "",
        pincode: prop.address.pincode || "",
        location: prop.address.location || "",
        mapUrl: prop.address.mapUrl || "",
      });
      setContactData({
        name: prop.contactPerson.name || "",
        designation: prop.contactPerson.designation || "Property Manager",
        phone: prop.contactPerson.phone || "",
        secondaryPhone: prop.contactPerson.secondaryPhone || "",
        email: prop.contactPerson.email || "",
      });
    }
  };

  // Profile Image Upload Handler
  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImageError("");
    if (file.size > 4.5 * 1024 * 1024) {
      setImageError("Image size must be 4.5MB or less for serverless upload.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    setImageUploading(true);
    try {
      const res = await fetch("/api/owner/profile/image", {
        method: "POST",
        headers: getOwnerAuthHeaders(),
        body: formData,
        credentials: "include",
      });

      const data = await res.json();
      if (!res.ok) {
        setImageError(data.error || "Failed to upload image.");
      } else {
        setProfile((prev) =>
          prev ? { ...prev, profileImage: data.profileImage } : null
        );
        // Sync with dashboard localStorage
        const storedOwner = localStorage.getItem("owner");
        if (storedOwner) {
          try {
            const parsed = JSON.parse(storedOwner);
            parsed.profileImage = data.profileImage;
            localStorage.setItem("owner", JSON.stringify(parsed));
            window.dispatchEvent(new Event("storage"));
          } catch {}
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Network error uploading image.";
      setImageError(msg);
    } finally {
      setImageUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // Remove Profile Image Handler
  const handleRemoveImage = async () => {
    if (!confirm("Are you sure you want to remove your profile photograph?")) return;
    setImageUploading(true);
    try {
      const res = await fetch("/api/owner/profile/image", {
        method: "DELETE",
        headers: getOwnerAuthHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        setProfile((prev) => (prev ? { ...prev, profileImage: "" } : null));
        const storedOwner = localStorage.getItem("owner");
        if (storedOwner) {
          try {
            const parsed = JSON.parse(storedOwner);
            parsed.profileImage = "";
            localStorage.setItem("owner", JSON.stringify(parsed));
            window.dispatchEvent(new Event("storage"));
          } catch {}
        }
      }
    } catch (err) {
      console.error("Failed to delete profile image:", err);
    } finally {
      setImageUploading(false);
    }
  };

  // Copy Owner ID to clipboard
  const handleCopyOwnerId = () => {
    if (profile?.ownerId) {
      navigator.clipboard.writeText(profile.ownerId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  // Tab 1: Save Personal Details
  const handleSavePersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    setPersonalError("");
    setPersonalSavedSuccess(false);

    if (fullName.trim().length < 2) {
      setPersonalError("Full Name must be at least 2 characters long.");
      return;
    }

    setPersonalSaving(true);
    try {
      const res = await fetch("/api/owner/profile", {
        method: "PATCH",
        headers: getOwnerAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({
          fullName: fullName.trim(),
          secondaryPhone: secondaryPhone.trim(),
          languages,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setPersonalError(data.error || "Failed to update personal details.");
      } else {
        setPersonalSavedSuccess(true);
        setHasUnsavedPersonal(false);
        // Refresh profile state
        const refreshed = await fetch("/api/owner/profile", {
          headers: getOwnerAuthHeaders(),
          credentials: "include",
        });
        if (refreshed.ok) {
          const freshData = await refreshed.json();
          setProfile(freshData);
        }

        // Synchronize with dashboard session
        const storedOwner = localStorage.getItem("owner");
        if (storedOwner) {
          try {
            const parsed = JSON.parse(storedOwner);
            parsed.ownerName = fullName.trim();
            parsed.fullName = fullName.trim();
            localStorage.setItem("owner", JSON.stringify(parsed));
            window.dispatchEvent(new Event("storage"));
          } catch {}
        }
        setTimeout(() => setPersonalSavedSuccess(false), 4000);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Network error while saving.";
      setPersonalError(msg);
    } finally {
      setPersonalSaving(false);
    }
  };

  // Add/remove languages
  const handleToggleLanguage = (lang: string) => {
    setHasUnsavedPersonal(true);
    if (languages.includes(lang)) {
      setLanguages(languages.filter((l) => l !== lang));
    } else {
      setLanguages([...languages, lang]);
    }
  };

  const handleAddCustomLanguage = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customLanguage.trim();
    if (trimmed && !languages.some((l) => l.toLowerCase() === trimmed.toLowerCase())) {
      const capitalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
      setLanguages([...languages, capitalized]);
      setCustomLanguage("");
      setHasUnsavedPersonal(true);
    }
  };

  // Tab 2: Save Property Address
  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddressError("");
    setAddressSavedSuccess(false);

    if (!selectedPropertyId) {
      setAddressError("No property selected.");
      return;
    }
    if (addressData.address.trim().length < 5) {
      setAddressError("Street address must be at least 5 characters.");
      return;
    }
    if (!addressData.city.trim()) {
      setAddressError("City is required.");
      return;
    }
    if (!addressData.state.trim()) {
      setAddressError("State is required.");
      return;
    }

    setAddressSaving(true);
    try {
      const res = await fetch(`/api/owner/properties/${selectedPropertyId}/address`, {
        method: "PATCH",
        headers: getOwnerAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify(addressData),
      });

      const data = await res.json();
      if (!res.ok) {
        setAddressError(data.error || "Failed to update property address.");
      } else {
        setAddressSavedSuccess(true);
        // Update local property record
        setProperties((prev) =>
          prev.map((p) =>
            p.id === selectedPropertyId ? { ...p, address: { ...p.address, ...addressData } } : p
          )
        );
        setTimeout(() => setAddressSavedSuccess(false), 4000);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Network error while saving address.";
      setAddressError(msg);
    } finally {
      setAddressSaving(false);
    }
  };

  // Tab 3: Save Contact Person
  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError("");
    setContactSavedSuccess(false);

    if (!selectedPropertyId) {
      setContactError("No property selected.");
      return;
    }
    if (contactData.name.trim().length < 2) {
      setContactError("Contact person name is required (min 2 characters).");
      return;
    }
    if (contactData.phone.replace(/\D/g, "").length < 10) {
      setContactError("Valid 10-digit primary contact phone number is required.");
      return;
    }

    setContactSaving(true);
    try {
      const res = await fetch(`/api/owner/properties/${selectedPropertyId}/contact`, {
        method: "PATCH",
        headers: getOwnerAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify(contactData),
      });

      const data = await res.json();
      if (!res.ok) {
        setContactError(data.error || "Failed to update property contact person.");
      } else {
        setContactSavedSuccess(true);
        // Update local property record
        setProperties((prev) =>
          prev.map((p) =>
            p.id === selectedPropertyId
              ? { ...p, contactPerson: { ...p.contactPerson, ...contactData } }
              : p
          )
        );
        setTimeout(() => setContactSavedSuccess(false), 4000);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Network error while saving contact.";
      setContactError(msg);
    } finally {
      setContactSaving(false);
    }
  };

  // "Use my personal details" workflow for Contact Person
  const handleUsePersonalDetailsForContact = () => {
    if (!profile) return;
    if (
      contactData.name &&
      !confirm(
        "This will replace the current contact person with your personal name, registered phone, and email. Continue?"
      )
    ) {
      return;
    }

    setContactData({
      name: profile.fullName || profile.ownerName || "",
      designation: "Property Owner",
      phone: profile.phone || "",
      secondaryPhone: profile.secondaryPhone || "",
      email: profile.email || "",
    });
  };

  // Tab 4: Initiate DigiLocker verification
  const handleInitiateKyc = async (docType: "pan" | "aadhaar") => {
    setKycError("");
    setKycSuccessMsg("");
    setKycInitiatingDoc(docType);

    try {
      const res = await fetch("/api/owner/kyc/initiate", {
        method: "POST",
        headers: getOwnerAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({ documentType: docType }),
      });

      const data = await res.json();
      if (!res.ok) {
        setKycError(data.error || "Failed to initiate DigiLocker verification.");
      } else if (data.redirectUrl) {
        window.location.href = data.redirectUrl;
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Network error initiating verification.";
      setKycError(msg);
    } finally {
      setKycInitiatingDoc(null);
    }
  };

  const handleRevokeKycConsent = async (docType: "pan" | "aadhaar") => {
    if (!confirm(`Are you sure you want to revoke verification and consent for your ${docType.toUpperCase()} document?`)) {
      return;
    }
    setKycLoading(true);
    try {
      const res = await fetch("/api/owner/kyc/consent/revoke", {
        method: "POST",
        headers: getOwnerAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({ documentType: docType }),
      });
      if (res.ok) {
        const [kycRes, profRes] = await Promise.all([
          fetch("/api/owner/kyc/status", { headers: getOwnerAuthHeaders(), credentials: "include" }),
          fetch("/api/owner/profile", { headers: getOwnerAuthHeaders(), credentials: "include" }),
        ]);
        if (kycRes.ok) setKycData(await kycRes.json());
        if (profRes.ok) setProfile(await profRes.json());
      }
    } catch (err) {
      console.error("Revoke error:", err);
    } finally {
      setKycLoading(false);
    }
  };

  // Tab 5: Bank Account Handlers
  const handleRequestBankOtp = async () => {
    setBankError("");
    setBankSuccessMsg("");

    if (!bankHolderName.trim() || bankHolderName.trim().length < 2) {
      setBankError("Account holder name is required (minimum 2 characters).");
      return;
    }
    if (!bankName.trim() || bankName.trim().length < 2) {
      setBankError("Bank name is required (minimum 2 characters).");
      return;
    }
    if (!bankAccountNumber.trim() || !/^\d{6,20}$/.test(bankAccountNumber.trim())) {
      setBankError("Valid numeric account number is required (6 to 20 digits).");
      return;
    }
    if (bankAccountNumber.trim() !== bankConfirmAccountNumber.trim()) {
      setBankError("Account number confirmation does not match entered account number.");
      return;
    }
    if (!bankIfsc.trim() || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(bankIfsc.trim().toUpperCase())) {
      setBankError("Invalid IFSC code format (e.g. HDFC0001234).");
      return;
    }

    setBankOtpLoading(true);
    try {
      const res = await fetch("/api/owner/bank-account/request-otp", {
        method: "POST",
        headers: getOwnerAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({
          accountHolderName: bankHolderName.trim(),
          bankName: bankName.trim(),
          accountNumber: bankAccountNumber.trim(),
          confirmAccountNumber: bankConfirmAccountNumber.trim(),
          ifscCode: bankIfsc.trim().toUpperCase(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setBankError(data.error || "Failed to dispatch verification code.");
      } else {
        setBankChallengeId(data.challengeId);
        setOtpExpirySeconds(data.expiresInSeconds || 300);
        setResendCooldownSeconds(data.resendAfterSeconds || 60);
        setRemainingOtpAttempts(3);
        setBankStage("OTP");
        setBankSuccessMsg(`Verification code sent to your registered mobile (${data.maskedPhone}).`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Network error requesting verification code.";
      setBankError(msg);
    } finally {
      setBankOtpLoading(false);
    }
  };

  const handleVerifyBankOtp = async () => {
    setBankError("");
    setBankSuccessMsg("");

    if (!bankOtp.trim() || !/^\d{6}$/.test(bankOtp.trim())) {
      setBankError("Please enter a valid 6-digit verification code.");
      return;
    }

    setBankOtpLoading(true);
    try {
      const res = await fetch("/api/owner/bank-account/verify-otp", {
        method: "POST",
        headers: getOwnerAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({
          challengeId: bankChallengeId,
          otp: bankOtp.trim(),
          accountHolderName: bankHolderName.trim(),
          bankName: bankName.trim(),
          accountNumber: bankAccountNumber.trim(),
          confirmAccountNumber: bankConfirmAccountNumber.trim(),
          ifscCode: bankIfsc.trim().toUpperCase(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setBankError(data.error || "Verification failed.");
        if (typeof data.remainingAttempts === "number") {
          setRemainingOtpAttempts(data.remainingAttempts);
        }
      } else {
        setBankAccountNumber("");
        setBankConfirmAccountNumber("");
        setBankOtp("");
        setBankChallengeId("");
        setBankStage("SUMMARY");
        setBankSuccessMsg(data.message || "Settlement bank account authorized and saved successfully!");

        const [bankRes, profRes] = await Promise.all([
          fetch("/api/owner/bank-account", { headers: getOwnerAuthHeaders(), credentials: "include" }),
          fetch("/api/owner/profile", { headers: getOwnerAuthHeaders(), credentials: "include" }),
        ]);
        if (bankRes.ok) setBankData(await bankRes.json());
        if (profRes.ok) setProfile(await profRes.json());
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Network error verifying code.";
      setBankError(msg);
    } finally {
      setBankOtpLoading(false);
    }
  };

  const handleVerifyBankOwnership = async () => {
    setOwnershipResultMsg("");
    setBankError("");
    setVerifyingOwnership(true);
    try {
      const res = await fetch("/api/owner/bank-account/verify-ownership", {
        method: "POST",
        headers: getOwnerAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) {
        setBankError(data.error || "Bank ownership verification failed.");
      } else {
        setOwnershipResultMsg(data.remarks || `Bank verification status: ${data.status}`);
        const bankRes = await fetch("/api/owner/bank-account", {
          headers: getOwnerAuthHeaders(),
          credentials: "include",
        });
        if (bankRes.ok) setBankData(await bankRes.json());
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Network error verifying bank ownership.";
      setBankError(msg);
    } finally {
      setVerifyingOwnership(false);
    }
  };

  const handleStartChangeBank = () => {
    setBankHolderName(profile?.fullName || profile?.ownerName || "");
    setBankName("");
    setBankAccountNumber("");
    setBankConfirmAccountNumber("");
    setBankIfsc("");
    setBankOtp("");
    setBankChallengeId("");
    setBankError("");
    setBankSuccessMsg("");
    setOwnershipResultMsg("");
    setBankStage("FORM");
  };

  // Initials for avatar fallback
  const ownerInitials = (profile?.fullName || profile?.ownerName || "PO")
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const selectedProperty = properties.find((p) => p.id === selectedPropertyId);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-44 bg-slate-200/80 rounded-[14px]" />
        <div className="h-12 bg-slate-200/80 rounded-2xl w-2/3" />
        <div className="h-96 bg-slate-200/80 rounded-[14px]" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Top Breadcrumb & Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
            <span>Owner Portal</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-blue-600">My Profile</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Account & Property Information
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Manage your personal profile, authorized property addresses, operational contacts, and verification readiness.
          </p>
        </div>
      </div>

      {/* Profile Header Summary Card */}
      <div className="bg-white rounded-[14px] p-6 sm:p-8 border border-slate-200/90 shadow-sm relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-bl from-blue-50 to-indigo-50/20 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          {/* Avatar and Owner Identity */}
          <div className="flex items-center gap-5">
            <div className="relative group">
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-[14px] bg-gradient-to-tr from-slate-900 via-indigo-950 to-blue-900 text-white flex items-center justify-center font-black text-2xl sm:text-3xl ring-4 ring-white shadow-xl overflow-hidden flex-shrink-0">
                {profile?.profileImage ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={profile.profileImage}
                    alt={profile.fullName || profile.ownerName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{ownerInitials}</span>
                )}
              </div>

              {/* Upload Overlay */}
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={imageUploading}
                className="absolute inset-0 bg-black/50 text-white rounded-[14px] opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-[10px] font-bold p-1 cursor-pointer"
                title="Change photograph"
              >
                <Upload className="w-4 h-4 mb-0.5" />
                <span>{imageUploading ? "Saving..." : "Change"}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleImageFileChange}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                  {profile?.fullName || profile?.ownerName || "Property Owner"}
                </h2>
                {/* Authoritative KYC Badge */}
                {profile?.verified ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>KYC Verified</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200">
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    <span>KYC Pending</span>
                  </span>
                )}
              </div>

              {/* Owner ID with Copy */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md border border-slate-200">
                  {profile?.ownerId || "YE-OWNER"}
                </span>
                <button
                  onClick={handleCopyOwnerId}
                  className="text-slate-400 hover:text-slate-700 transition-colors p-1"
                  title="Copy Owner ID"
                >
                  {copiedId ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
                <span className="text-xs text-slate-400">•</span>
                <span className="text-xs text-slate-600 font-medium">
                  {profile?.businessName || "Yatra Expertz Host"}
                </span>
              </div>

              {/* Email & Masked Phone */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 pt-0.5">
                <span>{profile?.email}</span>
                {profile?.maskedPhone && (
                  <>
                    <span>•</span>
                    <span>{profile.maskedPhone}</span>
                  </>
                )}
              </div>

              {/* Remove photo button if photo exists */}
              {profile?.profileImage && (
                <button
                  onClick={handleRemoveImage}
                  disabled={imageUploading}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:text-red-700 pt-1 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove photograph</span>
                </button>
              )}
            </div>
          </div>

          {/* Dynamic Profile Completion Progress */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 sm:p-5 w-full md:w-80 flex-shrink-0">
            <div className="flex items-center justify-between text-xs font-bold text-slate-800 mb-2">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                <span>Profile Completion</span>
              </span>
              <span className="text-blue-600 font-black">
                {profile?.completionPercentage ?? 0}%
              </span>
            </div>

            <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-gradient-to-r from-blue-600 to-indigo-600 h-full rounded-full transition-all duration-500"
                style={{ width: `${profile?.completionPercentage ?? 0}%` }}
              />
            </div>

            <div className="mt-3 grid grid-cols-2 gap-1.5 text-[11px]">
              <div className="flex items-center gap-1 text-slate-600">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    profile?.completionBreakdown?.photo ? "bg-emerald-500" : "bg-slate-300"
                  }`}
                />
                <span>Photo: {profile?.completionBreakdown?.photo ? "Added" : "Missing"}</span>
              </div>
              <div className="flex items-center gap-1 text-slate-600">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    profile?.completionBreakdown?.languages ? "bg-emerald-500" : "bg-slate-300"
                  }`}
                />
                <span>Languages: {profile?.completionBreakdown?.languages ? "Added" : "Missing"}</span>
              </div>
              <div className="flex items-center gap-1 text-slate-600">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    profile?.completionBreakdown?.propertyAddress === true
                      ? "bg-emerald-500"
                      : "bg-slate-300"
                  }`}
                />
                <span>Address: {profile?.hasProperties ? (profile?.completionBreakdown?.propertyAddress ? "Done" : "Pending") : "No Properties"}</span>
              </div>
              <div className="flex items-center gap-1 text-slate-600">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    profile?.completionBreakdown?.propertyContact === true
                      ? "bg-emerald-500"
                      : "bg-slate-300"
                  }`}
                />
                <span>Contact: {profile?.hasProperties ? (profile?.completionBreakdown?.propertyContact ? "Done" : "Pending") : "No Properties"}</span>
              </div>
            </div>
          </div>
        </div>

        {imageError && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
            <span>{imageError}</span>
          </div>
        )}
      </div>

      {/* Five Approved Profile Navigation Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-1.5 shadow-xs overflow-x-auto">
        <nav className="flex gap-1.5 sm:gap-2 min-w-max" aria-label="Profile navigation tabs">
          {[
            { id: "personal", label: "Personal Details", step: "1", icon: User },
            { id: "address", label: "Property Address", step: "2", icon: MapPin },
            { id: "contact", label: "Contact Person", step: "3", icon: Phone },
            { id: "kyc", label: "KYC Verification", step: "4", icon: ShieldCheck },
            { id: "bank", label: "Bank Account", step: "5", icon: Landmark },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`flex items-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "bg-[#0066CC] !text-white shadow-sm font-bold"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? "!text-white" : "text-slate-400"}`} />
                <span className={isActive ? "!text-white font-bold" : ""}>{tab.step}. {tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* =========================================================================
          TAB 1: PERSONAL DETAILS
         ========================================================================= */}
      {activeTab === "personal" && (
        <div className="bg-white rounded-[14px] p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Personal Information</h3>
            <p className="text-xs sm:text-sm text-slate-500">
              Update your authoritative host identity. Registered email and primary phone are protected credentials.
            </p>
          </div>

          {personalError && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
              <span>{personalError}</span>
            </div>
          )}

          {personalSavedSuccess && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>Personal details updated and synchronized with your active session.</span>
            </div>
          )}

          <form onSubmit={handleSavePersonal} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Full Name */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    setHasUnsavedPersonal(true);
                  }}
                  required
                  placeholder="e.g. Ramesh Chandra Sharma"
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Synchronizes with your dashboard greeting and guest-facing host profile.
                </p>
              </div>

              {/* Unique Owner ID (Read-only) */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                  <span>Unique Owner ID</span>
                  <Lock className="w-3 h-3 text-slate-400" />
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={profile?.ownerId || ""}
                    readOnly
                    className="w-full px-4 py-2.5 bg-slate-100/80 border border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-600 select-all cursor-not-allowed"
                  />
                  <button
                    type="button"
                    onClick={handleCopyOwnerId}
                    className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 transition-colors flex items-center gap-1.5"
                  >
                    {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId ? "Copied" : "Copy"}</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Immutable partner reference ID assigned to your account.
                </p>
              </div>

              {/* Registered Email (Protected) */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                  <span>Registered Email Address</span>
                  <Lock className="w-3 h-3 text-slate-400" />
                </label>
                <input
                  type="email"
                  value={profile?.email || ""}
                  readOnly
                  className="w-full px-4 py-2.5 bg-slate-100/80 border border-slate-200 rounded-xl text-sm text-slate-600 font-medium cursor-not-allowed"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Primary authentication identifier. Contact support to initiate a secure email transfer.
                </p>
              </div>

              {/* Registered Mobile (Protected) */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                  <span>Registered Mobile Number</span>
                  <Lock className="w-3 h-3 text-slate-400" />
                </label>
                <input
                  type="text"
                  value={profile?.phone || ""}
                  readOnly
                  className="w-full px-4 py-2.5 bg-slate-100/80 border border-slate-200 rounded-xl text-sm text-slate-600 font-medium cursor-not-allowed"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Primary authentication phone number. Protected for Step 8 mobile OTP bank verification.
                </p>
              </div>

              {/* Secondary Mobile Number */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Secondary Mobile Number <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="tel"
                  value={secondaryPhone}
                  onChange={(e) => {
                    setSecondaryPhone(e.target.value);
                    setHasUnsavedPersonal(true);
                  }}
                  placeholder="+91 9876543210"
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Operational backup number. Does not replace your primary login number.
                </p>
              </div>

              {/* Business Name */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Business / Legal Entity Name <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  defaultValue={profile?.businessName || ""}
                  readOnly
                  className="w-full px-4 py-2.5 bg-slate-100/80 border border-slate-200 rounded-xl text-sm text-slate-600 font-medium cursor-not-allowed"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Registered trading entity or property group title.
                </p>
              </div>
            </div>

            {/* Languages Spoken (Multi-select) */}
            <div className="pt-2">
              <label className="block text-xs font-bold text-slate-800 mb-2">
                Languages Spoken by Host & Staff
              </label>

              {/* Active Selected Chips */}
              <div className="flex flex-wrap gap-2 mb-3">
                {languages.length === 0 ? (
                  <span className="text-xs text-slate-400 italic">
                    No languages selected. Choose from the options below.
                  </span>
                ) : (
                  languages.map((lang) => (
                    <span
                      key={lang}
                      className="inline-flex items-center gap-1.5 text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 px-3 py-1 rounded-full"
                    >
                      <span>{lang}</span>
                      <button
                        type="button"
                        onClick={() => handleToggleLanguage(lang)}
                        className="text-blue-500 hover:text-blue-900"
                        title={`Remove ${lang}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))
                )}
              </div>

              {/* Quick Select Buttons */}
              <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-3">
                <p className="text-xs font-semibold text-slate-600">
                  Quick select popular Indian & international languages:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {POPULAR_LANGUAGES.map((lang) => {
                    const isSelected = languages.includes(lang);
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => handleToggleLanguage(lang)}
                        className={`text-xs px-2.5 py-1 rounded-lg border font-medium transition-colors ${
                          isSelected
                            ? "bg-blue-600 border-blue-600 text-white"
                            : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {isSelected ? `✓ ${lang}` : `+ ${lang}`}
                      </button>
                    );
                  })}
                </div>

                {/* Add Custom Language */}
                <div className="pt-2 flex items-center gap-2 max-w-sm">
                  <input
                    type="text"
                    value={customLanguage}
                    onChange={(e) => setCustomLanguage(e.target.value)}
                    placeholder="Add other language (e.g. French)"
                    className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomLanguage}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>

            {/* Save Action */}
            <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
              {hasUnsavedPersonal && (
                <span className="text-xs font-semibold text-amber-700 bg-amber-50 px-3 py-1 rounded-lg border border-amber-200">
                  You have unsaved changes. Click Save Changes to commit.
                </span>
              )}
              <div className="ml-auto">
                <button
                  type="submit"
                  disabled={personalSaving}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-sm rounded-xl shadow-md shadow-blue-500/20 transition-all flex items-center gap-2"
                >
                  {personalSaving && (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  )}
                  <span>{personalSaving ? "Saving..." : "Save Changes"}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* =========================================================================
          TAB 2: PROPERTY ADDRESS
         ========================================================================= */}
      {activeTab === "address" && (
        <div className="bg-white rounded-[14px] p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Property Addresses</h3>
            <p className="text-xs sm:text-sm text-slate-500">
              Manage the physical location, street address, and navigation links for each property you own.
            </p>
          </div>

          {/* If No Properties Listed */}
          {properties.length === 0 ? (
            <div className="text-center py-12 px-4 bg-slate-50 border border-dashed border-slate-300 rounded-2xl space-y-4">
              <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto">
                <Building2 className="w-6 h-6" />
              </div>
              <div className="max-w-md mx-auto">
                <h4 className="text-base font-bold text-slate-900">
                  You haven&apos;t listed a property yet. Add your first property to manage its address.
                </h4>
                <p className="text-xs text-slate-500 mt-1">
                  Once your property is listed, its street address, landmarks, and map coordinates will be manageable here.
                </p>
              </div>
              <Link
                href="/owner/properties/add"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-md shadow-blue-500/20 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>List Your Property</span>
              </Link>
            </div>
          ) : (
            <>
              {/* Property Selector */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-slate-50 border border-slate-200/80 rounded-2xl">
                <div className="flex items-center gap-3">
                  <Building2 className="w-5 h-5 text-blue-600 flex-shrink-0" />
                  <div>
                    <span className="text-xs font-bold text-slate-700 block">
                      Select Property to Manage Address:
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Managing address for: <strong>{selectedProperty?.name}</strong>
                    </span>
                  </div>
                </div>

                <select
                  value={selectedPropertyId}
                  onChange={(e) => handlePropertyChange(e.target.value)}
                  className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.propertyType})
                    </option>
                  ))}
                </select>
              </div>

              {addressError && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
                  <span>{addressError}</span>
                </div>
              )}

              {addressSavedSuccess && (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <span>Property address updated successfully in the canonical record.</span>
                </div>
              )}

              {/* Address Edit Form */}
              <form onSubmit={handleSaveAddress} className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Street Address */}
                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Complete Street Address <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={addressData.address}
                      onChange={(e) =>
                        setAddressData({ ...addressData, address: e.target.value })
                      }
                      required
                      placeholder="e.g. Near Mall Road, Hadimba Temple Way"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  {/* Address Line 2 / Area */}
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Area / Sub-locality <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      value={addressData.addressLine2}
                      onChange={(e) =>
                        setAddressData({ ...addressData, addressLine2: e.target.value })
                      }
                      placeholder="e.g. Old Manali"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  {/* Landmark */}
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Orientation Landmark <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      value={addressData.landmark}
                      onChange={(e) =>
                        setAddressData({ ...addressData, landmark: e.target.value })
                      }
                      placeholder="e.g. 200m before Clubhouse"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  {/* City */}
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      City / Destination <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={addressData.city}
                      onChange={(e) =>
                        setAddressData({ ...addressData, city: e.target.value })
                      }
                      required
                      placeholder="e.g. Manali"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  {/* State */}
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      State / UT <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={addressData.state}
                      onChange={(e) =>
                        setAddressData({ ...addressData, state: e.target.value })
                      }
                      required
                      placeholder="e.g. Himachal Pradesh"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  {/* PIN Code */}
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Postal PIN Code <span className="text-slate-400 font-normal">(6 digits)</span>
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={addressData.pincode}
                      onChange={(e) =>
                        setAddressData({ ...addressData, pincode: e.target.value })
                      }
                      placeholder="e.g. 175131"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  {/* Google Maps Link */}
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Google Maps Link <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <input
                      type="url"
                      value={addressData.mapUrl}
                      onChange={(e) =>
                        setAddressData({ ...addressData, mapUrl: e.target.value })
                      }
                      placeholder="https://maps.google.com/?q=..."
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
                  <p className="text-xs text-slate-400">
                    Updated address will be reflected in guest arrival vouchers and search listings.
                  </p>
                  <button
                    type="submit"
                    disabled={addressSaving}
                    className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-sm rounded-xl shadow-md shadow-blue-500/20 transition-all flex items-center gap-2"
                  >
                    {addressSaving && (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    )}
                    <span>{addressSaving ? "Saving..." : "Save Address"}</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      )}

      {/* =========================================================================
          TAB 3: CONTACT PERSON
         ========================================================================= */}
      {activeTab === "contact" && (
        <div className="bg-white rounded-[14px] p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Property Contact Person</h3>
            <p className="text-xs sm:text-sm text-slate-500">
              Designate the operational front-desk or manager contact for guest check-in calls and booking vouchers.
            </p>
          </div>

          {properties.length === 0 ? (
            <div className="text-center py-12 px-4 bg-slate-50 border border-dashed border-slate-300 rounded-2xl space-y-4">
              <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto">
                <Phone className="w-6 h-6" />
              </div>
              <div className="max-w-md mx-auto">
                <h4 className="text-base font-bold text-slate-900">
                  You haven&apos;t listed a property yet. Add your first property to manage its contact person.
                </h4>
              </div>
              <Link
                href="/owner/properties/add"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-md shadow-blue-500/20 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>List Your Property</span>
              </Link>
            </div>
          ) : (
            <>
              {/* Property Selector & Quick Fill Button */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-slate-50 border border-slate-200/80 rounded-2xl">
                <div className="flex items-center gap-3">
                  <Phone className="w-5 h-5 text-blue-600 flex-shrink-0" />
                  <div>
                    <span className="text-xs font-bold text-slate-700 block">
                      Select Property to Manage Contact:
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Managing contact for: <strong>{selectedProperty?.name}</strong>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedPropertyId}
                    onChange={(e) => handlePropertyChange(e.target.value)}
                    className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.propertyType})
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={handleUsePersonalDetailsForContact}
                    className="px-3.5 py-2 bg-white hover:bg-blue-50 border border-blue-200 text-blue-700 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                    <span>Use My Personal Details</span>
                  </button>
                </div>
              </div>

              {/* Guest Document Visibility Disclosure */}
              <div className="p-4 bg-amber-50/70 border border-amber-200/80 rounded-2xl flex items-start gap-3">
                <Info className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" />
                <div className="text-xs text-amber-900 leading-relaxed">
                  <strong>Guest Visibility Notice:</strong> The contact person&apos;s name and primary mobile number will be printed on booking confirmation vouchers and included in customer arrival SMS notifications so arriving guests can reach the property smoothly.
                </div>
              </div>

              {contactError && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
                  <span>{contactError}</span>
                </div>
              )}

              {contactSavedSuccess && (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <span>Contact person updated successfully and synchronized with host information.</span>
                </div>
              )}

              {/* Contact Edit Form */}
              <form onSubmit={handleSaveContact} className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Contact Person Name */}
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Contact Person Full Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={contactData.name}
                      onChange={(e) =>
                        setContactData({ ...contactData, name: e.target.value })
                      }
                      required
                      placeholder="e.g. Suresh Kumar"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  {/* Designation */}
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Designation / Role
                    </label>
                    <input
                      type="text"
                      value={contactData.designation}
                      onChange={(e) =>
                        setContactData({ ...contactData, designation: e.target.value })
                      }
                      placeholder="e.g. Property Manager, Front Desk, Owner"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  {/* Primary Mobile */}
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Primary Contact Mobile <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="tel"
                      value={contactData.phone}
                      onChange={(e) =>
                        setContactData({ ...contactData, phone: e.target.value })
                      }
                      required
                      placeholder="e.g. +91 9876543210"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      Printed on guest arrival vouchers. Must be answerable during check-in hours.
                    </p>
                  </div>

                  {/* Secondary Mobile */}
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Secondary Emergency Mobile <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <input
                      type="tel"
                      value={contactData.secondaryPhone}
                      onChange={(e) =>
                        setContactData({ ...contactData, secondaryPhone: e.target.value })
                      }
                      placeholder="e.g. +91 9812345678"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  {/* Contact Email */}
                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Contact Email Address <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <input
                      type="email"
                      value={contactData.email}
                      onChange={(e) =>
                        setContactData({ ...contactData, email: e.target.value })
                      }
                      placeholder="manager@myproperty.com"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 flex items-center justify-end">
                  <button
                    type="submit"
                    disabled={contactSaving}
                    className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-sm rounded-xl shadow-md shadow-blue-500/20 transition-all flex items-center gap-2"
                  >
                    {contactSaving && (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    )}
                    <span>{contactSaving ? "Saving..." : "Save Contact Person"}</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      )}

      {/* =========================================================================
          TAB 4: KYC VERIFICATION
         ========================================================================= */}
      {activeTab === "kyc" && (
        <div className="bg-white rounded-[14px] p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">DigiLocker Identity Verification</h3>
              <p className="text-xs sm:text-sm text-slate-500">
                Official, government-compliant digital verification via DigiLocker. Secure, instant, and tamper-proof.
              </p>
            </div>

            {/* Overall Status Badge */}
            <div className="flex items-center gap-2">
              {kycData?.overallStatus === "VERIFIED" ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-200">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>KYC Verified</span>
                </span>
              ) : kycData?.overallStatus === "PARTIALLY_VERIFIED" ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 bg-amber-50 px-3 py-1.5 rounded-full border border-amber-200">
                  <Clock className="w-4 h-4 text-amber-600" />
                  <span>1 of 2 Verified</span>
                </span>
              ) : kycData?.overallStatus === "ACTION_REQUIRED" ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 bg-amber-50 px-3 py-1.5 rounded-full border border-amber-200">
                  <AlertCircle className="w-4 h-4 text-amber-600" />
                  <span>Review Required</span>
                </span>
              ) : !kycData?.isConfigured ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-full border border-slate-200">
                  <ShieldAlert className="w-4 h-4 text-slate-400" />
                  <span>DigiLocker Not Configured</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-full border border-slate-200">
                  <Clock className="w-4 h-4 text-slate-400" />
                  <span>Verification Pending</span>
                </span>
              )}
            </div>
          </div>

          {/* Verification Progress Bar */}
          <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>Document Verification Progress</span>
              <span className="text-blue-600 font-black">
                {kycData?.verifiedCount || 0} of 2 Documents Verified
              </span>
            </div>
            <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-gradient-to-r from-blue-600 to-indigo-600 h-full rounded-full transition-all duration-500"
                style={{
                  width: `${((kycData?.verifiedCount || 0) / 2) * 100}%`,
                }}
              />
            </div>
            {kycData?.lastVerificationDate && (
              <p className="text-[11px] text-slate-400 pt-1">
                Last verified: {new Date(kycData.lastVerificationDate).toLocaleDateString()}
              </p>
            )}
          </div>

          {/* Unconfigured State Notice */}
          {!kycData?.isConfigured && (
            <div className="p-4 bg-amber-50/70 border border-amber-200/80 rounded-2xl flex items-start gap-3.5">
              <ShieldAlert className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-xs font-bold text-amber-900">
                  DigiLocker verification is currently unavailable.
                </p>
                <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
                  Official DigiLocker requester credentials have not been configured for live verification. Verification actions are safely disabled until platform administrator onboarding is completed.
                </p>
              </div>
            </div>
          )}

          {/* Status Feedback Banners */}
          {kycError && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
              <span>{kycError}</span>
            </div>
          )}

          {kycSuccessMsg && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>{kycSuccessMsg}</span>
            </div>
          )}

          {/* Document Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* PAN Card */}
            <div className="p-6 bg-slate-50/50 border border-slate-200 rounded-2xl space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Document 01
                </span>
                {kycData?.documents?.pan?.status === "VERIFIED" ? (
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    <span>Verified</span>
                  </span>
                ) : kycData?.documents?.pan?.status === "REVIEW_REQUIRED" ? (
                  <span className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                    Review Required
                  </span>
                ) : kycData?.documents?.pan?.status === "FAILED" ? (
                  <span className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 px-2.5 py-0.5 rounded-full">
                    Failed
                  </span>
                ) : kycData?.documents?.pan?.status === "CONSENT_DENIED" ? (
                  <span className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                    Consent Denied
                  </span>
                ) : (
                  <span className="text-[11px] font-bold text-slate-600 bg-slate-200/80 px-2.5 py-0.5 rounded-full">
                    Not Verified
                  </span>
                )}
              </div>

              <div>
                <h4 className="text-base font-extrabold text-slate-900">
                  Permanent Account Number (PAN)
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Income Tax Department, Government of India
                </p>
              </div>

              <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-1 font-mono text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>PAN Number:</span>
                  <span className="font-bold text-slate-700">
                    {kycData?.documents?.pan?.maskedIdentifier || "XXXXX 0000 X"}
                  </span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Verification Date:</span>
                  <span className="text-slate-600">
                    {kycData?.documents?.pan?.verifiedAt
                      ? new Date(kycData.documents.pan.verifiedAt).toLocaleDateString()
                      : "Pending Verification"}
                  </span>
                </div>
              </div>

              {kycData?.documents?.pan?.errorInfo && (
                <p className="text-[11px] text-amber-700 bg-amber-50 p-2 rounded-lg border border-amber-200">
                  {kycData.documents.pan.errorInfo}
                </p>
              )}

              {kycData?.documents?.pan?.status === "VERIFIED" ? (
                <div className="space-y-2">
                  <div className="w-full py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>PAN Verified & Audited</span>
                  </div>
                  <button
                    type="button"
                    disabled={kycLoading}
                    onClick={() => handleRevokeKycConsent("pan")}
                    className="w-full text-center text-[11px] font-semibold text-slate-400 hover:text-red-600 transition-colors py-1"
                  >
                    Revoke PAN verification
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!kycData?.isConfigured || kycInitiatingDoc === "pan"}
                  onClick={() => handleInitiateKyc("pan")}
                  className={`w-full py-2.5 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all ${
                    !kycData?.isConfigured
                      ? "bg-slate-200 text-slate-500 cursor-not-allowed"
                      : "bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/20"
                  }`}
                  title={
                    !kycData?.isConfigured
                      ? "DigiLocker verification is currently unavailable"
                      : "Initiate PAN verification via DigiLocker"
                  }
                >
                  {!kycData?.isConfigured ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>DigiLocker Unavailable</span>
                    </>
                  ) : kycInitiatingDoc === "pan" ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Connecting DigiLocker...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>
                        {kycData?.documents?.pan?.status === "FAILED" ||
                        kycData?.documents?.pan?.status === "CONSENT_DENIED"
                          ? "Retry with DigiLocker"
                          : "Verify with DigiLocker"}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Aadhaar Card */}
            <div className="p-6 bg-slate-50/50 border border-slate-200 rounded-2xl space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Document 02
                </span>
                {kycData?.documents?.aadhaar?.status === "VERIFIED" ? (
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    <span>Verified</span>
                  </span>
                ) : kycData?.documents?.aadhaar?.status === "REVIEW_REQUIRED" ? (
                  <span className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                    Review Required
                  </span>
                ) : kycData?.documents?.aadhaar?.status === "FAILED" ? (
                  <span className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 px-2.5 py-0.5 rounded-full">
                    Failed
                  </span>
                ) : kycData?.documents?.aadhaar?.status === "CONSENT_DENIED" ? (
                  <span className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                    Consent Denied
                  </span>
                ) : (
                  <span className="text-[11px] font-bold text-slate-600 bg-slate-200/80 px-2.5 py-0.5 rounded-full">
                    Not Verified
                  </span>
                )}
              </div>

              <div>
                <h4 className="text-base font-extrabold text-slate-900">
                  Aadhaar Card (UIDAI)
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Unique Identification Authority of India
                </p>
              </div>

              <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-1 font-mono text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>Aadhaar Number:</span>
                  <span className="font-bold text-slate-700">
                    {kycData?.documents?.aadhaar?.maskedIdentifier || "XXXX XXXX 0000"}
                  </span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Verification Date:</span>
                  <span className="text-slate-600">
                    {kycData?.documents?.aadhaar?.verifiedAt
                      ? new Date(kycData.documents.aadhaar.verifiedAt).toLocaleDateString()
                      : "Pending Verification"}
                  </span>
                </div>
              </div>

              {kycData?.documents?.aadhaar?.errorInfo && (
                <p className="text-[11px] text-amber-700 bg-amber-50 p-2 rounded-lg border border-amber-200">
                  {kycData.documents.aadhaar.errorInfo}
                </p>
              )}

              {kycData?.documents?.aadhaar?.status === "VERIFIED" ? (
                <div className="space-y-2">
                  <div className="w-full py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Aadhaar Verified & Audited</span>
                  </div>
                  <button
                    type="button"
                    disabled={kycLoading}
                    onClick={() => handleRevokeKycConsent("aadhaar")}
                    className="w-full text-center text-[11px] font-semibold text-slate-400 hover:text-red-600 transition-colors py-1"
                  >
                    Revoke Aadhaar verification
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!kycData?.isConfigured || kycInitiatingDoc === "aadhaar"}
                  onClick={() => handleInitiateKyc("aadhaar")}
                  className={`w-full py-2.5 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all ${
                    !kycData?.isConfigured
                      ? "bg-slate-200 text-slate-500 cursor-not-allowed"
                      : "bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/20"
                  }`}
                  title={
                    !kycData?.isConfigured
                      ? "DigiLocker verification is currently unavailable"
                      : "Initiate Aadhaar verification via DigiLocker"
                  }
                >
                  {!kycData?.isConfigured ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>DigiLocker Unavailable</span>
                    </>
                  ) : kycInitiatingDoc === "aadhaar" ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Connecting DigiLocker...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>
                        {kycData?.documents?.aadhaar?.status === "FAILED" ||
                        kycData?.documents?.aadhaar?.status === "CONSENT_DENIED"
                          ? "Retry with DigiLocker"
                          : "Verify with DigiLocker"}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Privacy & Legal Notice */}
          <div className="p-4 bg-blue-50/60 border border-blue-200/70 rounded-2xl text-xs text-blue-900 flex items-start gap-3">
            <Info className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong>Data Privacy & DPDP Act Compliance:</strong> Yatra Expertz complies with the Digital Personal Data Protection (DPDP) Act. We never request your DigiLocker passwords, Aadhaar OTPs, or biometric data. Document photographs are not stored on our servers; only cryptographically audited identity verification tokens are recorded.
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 5: BANK ACCOUNT (SETTLEMENT MANAGEMENT)
         ========================================================================= */}
      {activeTab === "bank" && (
        <div className="bg-white rounded-[14px] p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-5">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Bank Account Information</h3>
              <p className="text-xs sm:text-sm text-slate-500">
                Manage your settlement account securely.
              </p>
            </div>
            {bankData?.hasSavedAccount && bankStage === "SUMMARY" && (
              <button
                type="button"
                onClick={handleStartChangeBank}
                className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-200 hover:border-slate-300 rounded-xl text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 transition shadow-xs"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                Change Bank Account
              </button>
            )}
          </div>

          {/* Feedback & Error Alerts */}
          {bankError && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-600 mt-0.5 flex-shrink-0" />
              <div className="text-xs font-semibold text-rose-900 leading-relaxed">
                {bankError}
              </div>
            </div>
          )}

          {bankSuccessMsg && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 mt-0.5 flex-shrink-0" />
              <div className="text-xs font-semibold text-emerald-900 leading-relaxed">
                {bankSuccessMsg}
              </div>
            </div>
          )}

          {ownershipResultMsg && (
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-2xl flex items-start gap-3">
              <Info className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
              <div className="text-xs font-semibold text-blue-900 leading-relaxed">
                {ownershipResultMsg}
              </div>
            </div>
          )}

          {/* Unconfigured SMS Provider Notice */}
          {!bankData?.providers.sms.isConfigured && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-3.5">
              <Clock className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-xs font-bold text-amber-900">
                  SMS verification service is currently unavailable.
                </p>
                <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
                  Official SMS gateway credentials are not yet configured. Live mobile OTP authorization is disabled. Contact partner administration to activate live SMS delivery.
                </p>
              </div>
            </div>
          )}

          {/* =========================================================================
              STAGE 1: SAVED BANK ACCOUNT SUMMARY
             ========================================================================= */}
          {bankStage === "SUMMARY" && bankData?.hasSavedAccount && bankData.bankAccount && (
            <div className="space-y-6">
              {/* Bank Card Graphic */}
              <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
                <div className="absolute top-0 right-0 -mr-8 -mt-8 w-40 h-40 bg-blue-500/10 rounded-full blur-2xl pointer-events-none" />
                
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-2">
                    <Landmark className="w-5 h-5 text-blue-400" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      Settlement Account
                    </span>
                  </div>
                  <span className="px-2.5 py-1 bg-emerald-500/20 text-emerald-300 text-[11px] font-bold rounded-full border border-emerald-500/30">
                    Active (v{bankData.bankAccount.accountVersion})
                  </span>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="text-xs text-slate-400">Account Number</div>
                    <div className="text-xl sm:text-2xl font-mono tracking-widest text-white font-bold">
                      {bankData.bankAccount.maskedAccountNumber}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-700/60">
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase tracking-wider">Account Holder</div>
                      <div className="text-sm font-semibold text-slate-100 truncate">
                        {bankData.bankAccount.accountHolderName}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase tracking-wider">Bank Name</div>
                      <div className="text-sm font-semibold text-slate-100 truncate">
                        {bankData.bankAccount.bankName}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase tracking-wider">IFSC Code</div>
                      <div className="text-sm font-mono font-semibold text-blue-300">
                        {bankData.bankAccount.ifscCode}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Status Badges & Separate Verification Concepts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Mobile Authorization Status */}
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Phone className="w-4 h-4 text-slate-500" />
                      Mobile Authorization
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      <Check className="w-3 h-3" />
                      Authorized
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Authorized via OTP delivered to registered mobile ({bankData.bankAccount.mobileAuthorization.maskedPhone}) on {new Date(bankData.bankAccount.mobileAuthorization.authorizedAt).toLocaleDateString()}.
                  </p>
                </div>

                {/* Bank Ownership Verification Status */}
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-slate-500" />
                      Bank Ownership Verification
                    </span>
                    {bankData.bankAccount.bankVerification.status === "VERIFIED" ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        <Check className="w-3 h-3" />
                        Verified
                      </span>
                    ) : bankData.bankAccount.bankVerification.status === "REVIEW_REQUIRED" ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        <AlertCircle className="w-3 h-3" />
                        Review Required
                      </span>
                    ) : bankData.bankAccount.bankVerification.status === "FAILED" ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                        <X className="w-3 h-3" />
                        Failed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                        <Clock className="w-3 h-3" />
                        Pending Verification
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {bankData.bankAccount.bankVerification.remarks ||
                      (bankData.bankAccount.bankVerification.status === "VERIFIED"
                        ? "Account ownership verified via Cashfree Secure ID Penny Drop."
                        : "Account ownership verification is pending provider validation.")}
                  </p>
                </div>
              </div>

              {/* Ownership Verification Action */}
              {bankData.bankAccount.bankVerification.status !== "VERIFIED" && (
                <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                  <div className="text-xs text-slate-500">
                    Validate bank account holder name matching via Cashfree Secure ID.
                  </div>
                  <button
                    type="button"
                    onClick={handleVerifyBankOwnership}
                    disabled={verifyingOwnership}
                    className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold text-xs rounded-xl shadow-xs transition inline-flex items-center gap-2"
                  >
                    {verifyingOwnership ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        Verifying at Bank...
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Verify Bank Ownership
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* =========================================================================
              STAGE 2: BANK ACCOUNT INPUT FORM
             ========================================================================= */}
          {bankStage === "FORM" && (
            <div className="space-y-6">
              {/* Security Guidance Banner */}
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-2xl flex items-start gap-3.5">
                <ShieldCheck className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-xs font-bold text-blue-900">
                    Two-Factor Authorization Required
                  </p>
                  <p className="text-xs text-blue-800 mt-0.5 leading-relaxed">
                    To safeguard partner revenue, bank account changes are cryptographically bound and require verification via your registered mobile number ({profile?.maskedPhone || bankData?.ownerPhone || "registered mobile"}).
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Account Holder Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={bankHolderName}
                    onChange={(e) => setBankHolderName(e.target.value)}
                    placeholder="Legal or Registered Business Name"
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Supports individual savings accounts as well as registered business names.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Bank Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. State Bank of India, HDFC Bank, ICICI Bank"
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Account Number <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showAccountNumber ? "text" : "password"}
                      value={bankAccountNumber}
                      onChange={(e) => setBankAccountNumber(e.target.value.replace(/\D/g, ""))}
                      placeholder="Account Number (Preserves leading zeros)"
                      className="w-full px-4 py-2.5 pr-10 bg-white border border-slate-200 rounded-xl text-sm font-mono font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAccountNumber(!showAccountNumber)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                    >
                      {showAccountNumber ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Confirm Account Number <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmAccountNumber ? "text" : "password"}
                      value={bankConfirmAccountNumber}
                      onChange={(e) => setBankConfirmAccountNumber(e.target.value.replace(/\D/g, ""))}
                      placeholder="Re-enter Account Number"
                      className="w-full px-4 py-2.5 pr-10 bg-white border border-slate-200 rounded-xl text-sm font-mono font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmAccountNumber(!showConfirmAccountNumber)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                    >
                      {showConfirmAccountNumber ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    IFSC Code <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={bankIfsc}
                    onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                    placeholder="e.g. HDFC0001234"
                    maxLength={11}
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-mono uppercase font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Standard 11-character Indian Financial System Code.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Registered Mobile for Authorization
                  </label>
                  <div className="w-full px-4 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-sm font-semibold text-slate-600 flex items-center justify-between">
                    <span>{profile?.maskedPhone || bankData?.ownerPhone || "Not Configured"}</span>
                    <span className="text-[11px] text-emerald-600 font-bold flex items-center gap-1">
                      <Lock className="w-3 h-3" /> Authoritative Phone
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Authorization destination is locked to your verified owner record.
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
                {bankData?.hasSavedAccount ? (
                  <button
                    type="button"
                    onClick={() => {
                      setBankStage("SUMMARY");
                      setBankError("");
                    }}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800"
                  >
                    Cancel
                  </button>
                ) : (
                  <span className="text-xs text-slate-400">
                    All financial information is encrypted with AES-256-GCM.
                  </span>
                )}

                <button
                  type="button"
                  onClick={handleRequestBankOtp}
                  disabled={bankOtpLoading || !bankData?.providers.sms.isConfigured}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-sm rounded-xl transition shadow-xs inline-flex items-center gap-2"
                >
                  {bankOtpLoading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Sending Verification Code...
                    </>
                  ) : (
                    <>
                      <Phone className="w-4 h-4" />
                      Request Mobile OTP
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* =========================================================================
              STAGE 3: REGISTERED MOBILE OTP VERIFICATION
             ========================================================================= */}
          {bankStage === "OTP" && (
            <div className="max-w-md mx-auto p-6 bg-slate-50 border border-slate-200 rounded-2xl space-y-6">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBankStage("FORM")}
                  className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 rounded-lg transition"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Enter Verification Code</h4>
                  <p className="text-xs text-slate-500">
                    Sent to {bankData?.ownerPhone || profile?.maskedPhone}
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 text-center">
                    6-Digit Mobile Authorization Code
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={bankOtp}
                    onChange={(e) => setBankOtp(e.target.value.replace(/\D/g, ""))}
                    placeholder="••••••"
                    className="w-full text-center tracking-[0.5em] text-2xl font-mono py-3 px-4 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition font-bold"
                  />
                  <div className="flex items-center justify-between text-xs text-slate-500 mt-2 px-1">
                    <span>
                      Expires in:{" "}
                      <strong className="text-slate-700">
                        {Math.floor(otpExpirySeconds / 60)}:
                        {String(otpExpirySeconds % 60).padStart(2, "0")}
                      </strong>
                    </span>
                    <span>
                      Attempts remaining:{" "}
                      <strong className="text-slate-700">{remainingOtpAttempts}</strong>
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleVerifyBankOtp}
                  disabled={bankOtpLoading || bankOtp.length !== 6 || otpExpirySeconds <= 0}
                  className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-sm rounded-xl transition shadow-xs flex items-center justify-center gap-2"
                >
                  {bankOtpLoading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Authorizing...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      Authorize & Save Account
                    </>
                  )}
                </button>

                <div className="flex items-center justify-between text-xs pt-2">
                  <button
                    type="button"
                    onClick={handleRequestBankOtp}
                    disabled={resendCooldownSeconds > 0 || bankOtpLoading}
                    className="text-blue-600 hover:text-blue-800 disabled:text-slate-400 font-bold"
                  >
                    {resendCooldownSeconds > 0
                      ? `Resend Code in ${resendCooldownSeconds}s`
                      : "Resend Code"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBankStage("FORM")}
                    className="text-slate-500 hover:text-slate-700"
                  >
                    Change Bank Details
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
