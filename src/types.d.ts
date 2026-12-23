import type { Session as OGSession, DefaultSession } from "@auth/core/types"

declare module "@auth/core/types" {
  interface Session extends OGSession {
    user?: {
      id: string
    } & DefaultSession["user"]
  }
  interface CBCommandCategory {
    catname: string
    commands: Array<CBCommand>
  }
  interface CBCommand {
    name: string
    help: string
    options: Array<CBCommandOption>
  }
  interface CBCommandOption {
    name: string
    description: string
    type: string
  }
}

// Drawflow has no types; declare module to silence TS error
declare module 'drawflow';