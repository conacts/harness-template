import { createFlagsDiscoveryEndpoint, getProviderData } from "flags/next"

// The Flags SDK expects the endpoint to receive only flag definitions.
import * as flags from "@repo/feature-flags"

export const getFlags = createFlagsDiscoveryEndpoint(async () => getProviderData(flags))
