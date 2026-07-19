"use client";
import Image from "next/image";
import { useEffect, useState, useTransition } from "react";
import { Upload } from "lucide-react";
import {
  uploadAvatarAction,
  uploadOrganizationLogoAction,
} from "@/actions/storage";
import { useAppStore } from "@/store/app-store";

export function AvatarUpload() {
  const backend = useAppStore((s) => s.backendConnected);
  const [preview, setPreview] = useState(""),
    [pending, start] = useTransition();
  useEffect(
    () => () => {
      if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  return (
    <div className="upload-box">
      {preview ? (
        <Image
          unoptimized
          width={52}
          height={52}
          src={preview}
          alt="Avatar preview"
        />
      ) : (
        <Upload size={20} />
      )}
      <span>
        <b>Profile avatar</b>
        <small>Private PNG, JPG, or WebP up to 2 MB</small>
      </span>
      <label className="button secondary-button">
        {pending ? "Uploading…" : "Choose file"}
        <input
          hidden
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={pending}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            const local = URL.createObjectURL(file);
            setPreview(local);
            if (!backend) return;
            const data = new FormData();
            data.set("file", file);
            start(async () => {
              try {
                const url = await uploadAvatarAction(data);
                URL.revokeObjectURL(local);
                setPreview(url);
              } catch (error) {
                window.dispatchEvent(
                  new CustomEvent("toast", {
                    detail: {
                      message:
                        error instanceof Error
                          ? error.message
                          : "Upload failed",
                      tone: "error",
                    },
                  }),
                );
              }
            });
          }}
        />
      </label>
    </div>
  );
}

export function OrganizationLogoUpload() {
  const backend = useAppStore((s) => s.backendConnected);
  const [preview, setPreview] = useState(""),
    [pending, start] = useTransition();
  useEffect(
    () => () => {
      if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  return (
    <div className="upload-box">
      {preview ? (
        <Image
          unoptimized
          width={52}
          height={52}
          src={preview}
          alt="Organization logo preview"
        />
      ) : (
        <Upload size={20} />
      )}
      <span>
        <b>Organization logo</b>
        <small>Private PNG, JPG, or WebP up to 2 MB</small>
      </span>
      <label className="button secondary-button">
        {pending ? "Uploading…" : "Choose file"}
        <input
          hidden
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={pending}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            const local = URL.createObjectURL(file);
            setPreview(local);
            if (!backend) return;
            const data = new FormData();
            data.set("file", file);
            start(async () => {
              try {
                const url = await uploadOrganizationLogoAction(data);
                URL.revokeObjectURL(local);
                setPreview(url);
              } catch (error) {
                window.dispatchEvent(
                  new CustomEvent("toast", {
                    detail:
                      error instanceof Error ? error.message : "Upload failed",
                  }),
                );
              }
            });
          }}
        />
      </label>
    </div>
  );
}
