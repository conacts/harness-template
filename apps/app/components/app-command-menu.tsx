"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Search } from "lucide-react"

import { appCommandGroups, type AppCommand } from "@/lib/commands"
import { appKeyboardShortcuts, isCommandMenuShortcut } from "@/lib/keyboard-shortcuts"
import { Button } from "@repo/ui/components/button"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@repo/ui/components/command"

export function AppCommandMenu(): React.JSX.Element {
  const router = useRouter()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isCommandMenuShortcut(event)) {
        return
      }

      event.preventDefault()
      setOpen((current) => !current)
    }

    window.addEventListener("keydown", handleKeyDown)

    return () => {
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [])

  const runCommand = (command: AppCommand) => {
    setOpen(false)

    if (command.href !== undefined && command.href.length > 0) {
      router.push(command.href)
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        title={`Search (${appKeyboardShortcuts.commandMenu.display})`}
        onClick={() => {
          setOpen(true)
        }}
      >
        <Search className="size-4" aria-hidden="true" />
        <span className="sr-only">Search</span>
      </Button>

      <CommandDialog open={open} onOpenChange={setOpen} title="Search" description="Search the app">
        <Command>
          <CommandInput placeholder="Search commands..." />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>
            {appCommandGroups.map((group, index) => (
              <div key={group.heading}>
                {index > 0 ? <CommandSeparator /> : null}
                <CommandGroup heading={group.heading}>
                  {group.commands.map((command) => (
                    <CommandItem
                      key={command.id}
                      value={`${command.label} ${command.description}`}
                      onSelect={() => {
                        runCommand(command)
                      }}
                    >
                      <span>{command.label}</span>
                      <span className="truncate text-muted-foreground">{command.description}</span>
                      {command.shortcut !== undefined && command.shortcut.length > 0 ? (
                        <CommandShortcut>{command.shortcut}</CommandShortcut>
                      ) : null}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </div>
            ))}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  )
}
