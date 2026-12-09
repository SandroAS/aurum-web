"use client";

import Link from "next/link";
import { LogOutIcon, SearchIcon, UserIcon } from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLogout } from "@/hooks/use-session";
import { ROLE_HOME, ROLE_LABEL } from "@/lib/auth/constants";
import type { SessionHint } from "@/lib/auth/session";

export function UserMenu({ user, compact }: { user: SessionHint; compact?: boolean }) {
  const logout = useLogout();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex items-center gap-2 rounded-full p-0.5 pr-2 text-left transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring" aria-label="Account menu">
        <UserAvatar name={user.name} src={user.avatar_url} className="size-8" />
        {!compact ? (
          <span className="hidden flex-col leading-tight lg:flex">
            <span className="text-sm font-medium">{user.name}</span>
            <span className="text-[0.7rem] text-muted-foreground">{ROLE_LABEL[user.role]}</span>
          </span>
        ) : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>
          <span className="block text-sm font-medium text-foreground">{user.name}</span>
          <span className="block truncate">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={ROLE_HOME[user.role]}>
            <UserIcon /> My workspace
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/search">
            <SearchIcon /> Browse homes
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void logout()}>
          <LogOutIcon /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
