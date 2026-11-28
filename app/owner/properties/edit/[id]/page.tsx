"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";

export default function OwnerPropertyEditRedirect() {
  const params = useParams();
  const router = useRouter();

  useEffect(() => {
    if (params?.id) {
      router.replace(`/owner/properties/add?edit=${params.id}`);
    } else {
      router.replace("/owner/properties");
    }
  }, [params, router]);

  return (
    <div className="py-24 text-center text-xs text-slate-400">
      Loading property editor...
    </div>
  );
}
