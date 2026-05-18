import { createRoute, OpenAPIHono } from "@hono/zod-openapi"

import { validationErrorHook } from "../../middleware/validation.js"
import { errorResponseSchema } from "../../schemas.js"

import {
  createMembershipBodySchema,
  createOrganizationBodySchema,
  createUserBodySchema,
  idParamSchema,
  identityOverviewResponseSchema,
  membershipResponseSchema,
  membershipsResponseSchema,
  organizationResponseSchema,
  organizationsResponseSchema,
  updateMembershipBodySchema,
  updateOrganizationBodySchema,
  updateUserBodySchema,
  userResponseSchema,
  usersResponseSchema,
} from "./schemas.js"
import { createIdentityService, type IdentityService } from "./service.js"

type CreateIdentityRoutesOptions = {
  service?: IdentityService
}

const json = "application/json"

const identityOverviewRoute = createRoute({
  method: "get",
  path: "/",
  summary: "Describe the identity domain module.",
  tags: ["Identity"],
  responses: {
    200: {
      content: {
        [json]: {
          schema: identityOverviewResponseSchema,
        },
      },
      description: "Identity module metadata.",
    },
  },
})

const listUsersRoute = createRoute({
  method: "get",
  path: "/users",
  summary: "List users.",
  tags: ["Identity Users"],
  responses: {
    200: {
      content: {
        [json]: {
          schema: usersResponseSchema,
        },
      },
      description: "Users in the current worktree database.",
    },
  },
})

const getUserRoute = createRoute({
  method: "get",
  path: "/users/{id}",
  request: {
    params: idParamSchema,
  },
  summary: "Get a user.",
  tags: ["Identity Users"],
  responses: {
    200: {
      content: {
        [json]: {
          schema: userResponseSchema,
        },
      },
      description: "The requested user.",
    },
    404: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "User not found.",
    },
  },
})

const createUserRoute = createRoute({
  method: "post",
  path: "/users",
  request: {
    body: {
      content: {
        [json]: {
          schema: createUserBodySchema,
        },
      },
      required: true,
    },
  },
  summary: "Create a user.",
  tags: ["Identity Users"],
  responses: {
    201: {
      content: {
        [json]: {
          schema: userResponseSchema,
        },
      },
      description: "The created user.",
    },
    400: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "Invalid request body.",
    },
    409: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "User email already exists.",
    },
  },
})

const updateUserRoute = createRoute({
  method: "patch",
  path: "/users/{id}",
  request: {
    body: {
      content: {
        [json]: {
          schema: updateUserBodySchema,
        },
      },
      required: true,
    },
    params: idParamSchema,
  },
  summary: "Update a user.",
  tags: ["Identity Users"],
  responses: {
    200: {
      content: {
        [json]: {
          schema: userResponseSchema,
        },
      },
      description: "The updated user.",
    },
    400: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "Invalid request body.",
    },
    404: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "User not found.",
    },
    409: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "User email already exists.",
    },
  },
})

const deleteUserRoute = createRoute({
  method: "delete",
  path: "/users/{id}",
  request: {
    params: idParamSchema,
  },
  summary: "Delete a user.",
  tags: ["Identity Users"],
  responses: {
    204: {
      description: "The user was deleted.",
    },
    404: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "User not found.",
    },
  },
})

const listOrganizationsRoute = createRoute({
  method: "get",
  path: "/organizations",
  summary: "List organizations.",
  tags: ["Identity Organizations"],
  responses: {
    200: {
      content: {
        [json]: {
          schema: organizationsResponseSchema,
        },
      },
      description: "Organizations in the current worktree database.",
    },
  },
})

const getOrganizationRoute = createRoute({
  method: "get",
  path: "/organizations/{id}",
  request: {
    params: idParamSchema,
  },
  summary: "Get an organization.",
  tags: ["Identity Organizations"],
  responses: {
    200: {
      content: {
        [json]: {
          schema: organizationResponseSchema,
        },
      },
      description: "The requested organization.",
    },
    404: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "Organization not found.",
    },
  },
})

const createOrganizationRoute = createRoute({
  method: "post",
  path: "/organizations",
  request: {
    body: {
      content: {
        [json]: {
          schema: createOrganizationBodySchema,
        },
      },
      required: true,
    },
  },
  summary: "Create an organization.",
  tags: ["Identity Organizations"],
  responses: {
    201: {
      content: {
        [json]: {
          schema: organizationResponseSchema,
        },
      },
      description: "The created organization.",
    },
    400: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "Invalid request body.",
    },
    409: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "Organization slug already exists.",
    },
  },
})

const updateOrganizationRoute = createRoute({
  method: "patch",
  path: "/organizations/{id}",
  request: {
    body: {
      content: {
        [json]: {
          schema: updateOrganizationBodySchema,
        },
      },
      required: true,
    },
    params: idParamSchema,
  },
  summary: "Update an organization.",
  tags: ["Identity Organizations"],
  responses: {
    200: {
      content: {
        [json]: {
          schema: organizationResponseSchema,
        },
      },
      description: "The updated organization.",
    },
    400: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "Invalid request body.",
    },
    404: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "Organization not found.",
    },
    409: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "Organization slug already exists.",
    },
  },
})

const deleteOrganizationRoute = createRoute({
  method: "delete",
  path: "/organizations/{id}",
  request: {
    params: idParamSchema,
  },
  summary: "Delete an organization.",
  tags: ["Identity Organizations"],
  responses: {
    204: {
      description: "The organization was deleted.",
    },
    404: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "Organization not found.",
    },
  },
})

const listMembershipsRoute = createRoute({
  method: "get",
  path: "/memberships",
  summary: "List memberships.",
  tags: ["Identity Memberships"],
  responses: {
    200: {
      content: {
        [json]: {
          schema: membershipsResponseSchema,
        },
      },
      description: "Memberships in the current worktree database.",
    },
  },
})

const getMembershipRoute = createRoute({
  method: "get",
  path: "/memberships/{id}",
  request: {
    params: idParamSchema,
  },
  summary: "Get a membership.",
  tags: ["Identity Memberships"],
  responses: {
    200: {
      content: {
        [json]: {
          schema: membershipResponseSchema,
        },
      },
      description: "The requested membership.",
    },
    404: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "Membership not found.",
    },
  },
})

const createMembershipRoute = createRoute({
  method: "post",
  path: "/memberships",
  request: {
    body: {
      content: {
        [json]: {
          schema: createMembershipBodySchema,
        },
      },
      required: true,
    },
  },
  summary: "Create a membership.",
  tags: ["Identity Memberships"],
  responses: {
    201: {
      content: {
        [json]: {
          schema: membershipResponseSchema,
        },
      },
      description: "The created membership.",
    },
    400: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "Invalid request body or missing referenced resource.",
    },
    409: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "Membership already exists.",
    },
  },
})

const updateMembershipRoute = createRoute({
  method: "patch",
  path: "/memberships/{id}",
  request: {
    body: {
      content: {
        [json]: {
          schema: updateMembershipBodySchema,
        },
      },
      required: true,
    },
    params: idParamSchema,
  },
  summary: "Update a membership role.",
  tags: ["Identity Memberships"],
  responses: {
    200: {
      content: {
        [json]: {
          schema: membershipResponseSchema,
        },
      },
      description: "The updated membership.",
    },
    400: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "Invalid request body.",
    },
    404: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "Membership not found.",
    },
  },
})

const deleteMembershipRoute = createRoute({
  method: "delete",
  path: "/memberships/{id}",
  request: {
    params: idParamSchema,
  },
  summary: "Delete a membership.",
  tags: ["Identity Memberships"],
  responses: {
    204: {
      description: "The membership was deleted.",
    },
    404: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "Membership not found.",
    },
  },
})

export function createIdentityRoutes(
  options: CreateIdentityRoutesOptions = {}
) {
  const service = options.service ?? createIdentityService()
  const app = new OpenAPIHono({
    defaultHook: validationErrorHook,
  })

  app.openapi(identityOverviewRoute, (c) =>
    c.json(
      {
        module: "identity",
        resources: ["users", "organizations", "memberships"],
      },
      200
    )
  )

  app.openapi(listUsersRoute, async (c) =>
    c.json({ users: await service.listUsers() }, 200)
  )
  app.openapi(getUserRoute, async (c) =>
    c.json({ user: await service.getUser(c.req.valid("param").id) }, 200)
  )
  app.openapi(createUserRoute, async (c) =>
    c.json({ user: await service.createUser(c.req.valid("json")) }, 201)
  )
  app.openapi(updateUserRoute, async (c) =>
    c.json(
      {
        user: await service.updateUser(
          c.req.valid("param").id,
          c.req.valid("json")
        ),
      },
      200
    )
  )
  app.openapi(deleteUserRoute, async (c) => {
    await service.deleteUser(c.req.valid("param").id)

    return c.body(null, 204)
  })

  app.openapi(listOrganizationsRoute, async (c) =>
    c.json({ organizations: await service.listOrganizations() }, 200)
  )
  app.openapi(getOrganizationRoute, async (c) =>
    c.json(
      {
        organization: await service.getOrganization(c.req.valid("param").id),
      },
      200
    )
  )
  app.openapi(createOrganizationRoute, async (c) =>
    c.json(
      {
        organization: await service.createOrganization(c.req.valid("json")),
      },
      201
    )
  )
  app.openapi(updateOrganizationRoute, async (c) =>
    c.json(
      {
        organization: await service.updateOrganization(
          c.req.valid("param").id,
          c.req.valid("json")
        ),
      },
      200
    )
  )
  app.openapi(deleteOrganizationRoute, async (c) => {
    await service.deleteOrganization(c.req.valid("param").id)

    return c.body(null, 204)
  })

  app.openapi(listMembershipsRoute, async (c) =>
    c.json({ memberships: await service.listMemberships() }, 200)
  )
  app.openapi(getMembershipRoute, async (c) =>
    c.json(
      { membership: await service.getMembership(c.req.valid("param").id) },
      200
    )
  )
  app.openapi(createMembershipRoute, async (c) =>
    c.json(
      { membership: await service.createMembership(c.req.valid("json")) },
      201
    )
  )
  app.openapi(updateMembershipRoute, async (c) =>
    c.json(
      {
        membership: await service.updateMembership(
          c.req.valid("param").id,
          c.req.valid("json")
        ),
      },
      200
    )
  )
  app.openapi(deleteMembershipRoute, async (c) => {
    await service.deleteMembership(c.req.valid("param").id)

    return c.body(null, 204)
  })

  return app
}

export const identityRoutes = createIdentityRoutes()
