import { readFetchInputUrl } from "@repo/vitest-config/fetch"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { ConnectorsProviderError } from "../../errors.js"
import { createGoogleDriveClient } from "./client.js"

describe("google drive client", () => {
  it("lists files through the Drive API with auth headers and cursor parameters", async () => {
    const requests: Array<{ readonly init?: RequestInit; readonly url: string }> = []
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      requests.push({
        init,
        url: readFetchInputUrl(input),
      })

      return new Response(
        JSON.stringify({
          files: [
            {
              id: "drive_file_1",
              mimeType: "text/plain",
              name: "Answers.txt",
              trashed: false,
            },
          ],
          nextPageToken: "page_2",
        }),
        {
          headers: {
            "content-type": "application/json",
          },
          status: 200,
        }
      )
    })
    const client = createGoogleDriveClient({
      baseUrl: "https://drive.example.test",
      fetch: fetchMock,
      pageSize: 25,
    })

    const result = await Effect.runPromise(
      client.listFilesEffect(
        {
          accessToken: "access_token_test",
        },
        {
          pageToken: "page_1",
        }
      )
    )

    expect(result).toEqual({
      files: [
        {
          id: "drive_file_1",
          mimeType: "text/plain",
          name: "Answers.txt",
          trashed: false,
        },
      ],
      nextPageToken: "page_2",
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const requestUrl = new URL(requests[0]?.url ?? "")

    expect(requestUrl.origin).toBe("https://drive.example.test")
    expect(requestUrl.pathname).toBe("/drive/v3/files")
    expect(requestUrl.searchParams.get("pageSize")).toBe("25")
    expect(requestUrl.searchParams.get("pageToken")).toBe("page_1")
    expect(requestUrl.searchParams.get("q")).toBe(
      "mimeType != 'application/vnd.google-apps.folder'"
    )
    expect(requests[0]?.init?.headers).toMatchObject({
      Authorization: "Bearer access_token_test",
    })
  })

  it("treats an omitted files field as an empty Drive page", async () => {
    const client = createGoogleDriveClient({
      baseUrl: "https://drive.example.test",
      fetch: vi.fn<typeof fetch>(
        async () =>
          new Response(JSON.stringify({}), {
            headers: {
              "content-type": "application/json",
            },
            status: 200,
          })
      ),
    })

    const result = await Effect.runPromise(
      client.listFilesEffect(
        {
          accessToken: "access_token_test",
        },
        {}
      )
    )

    expect(result).toEqual({
      files: [],
      nextPageToken: null,
    })
  })

  it.each([
    { files: null, label: "null" },
    { files: {}, label: "an object" },
    { files: "not-an-array", label: "a string" },
  ])("rejects a Drive files field containing $label", async ({ files }) => {
    const client = createGoogleDriveClient({
      baseUrl: "https://drive.example.test",
      fetch: vi.fn<typeof fetch>(
        async () =>
          new Response(JSON.stringify({ files }), {
            headers: {
              "content-type": "application/json",
            },
            status: 200,
          })
      ),
    })

    const error = await Effect.runPromise(
      Effect.flip(
        client.listFilesEffect(
          {
            accessToken: "access_token_test",
          },
          {}
        )
      )
    )

    expect(error).toBeInstanceOf(ConnectorsProviderError)
    expect(error).toMatchObject({
      code: "GOOGLE_DRIVE_INVALID_RESPONSE",
      message: "Google Drive file list response field files must be an array when present.",
      operation: "sync",
      providerId: "google_drive",
      retryable: false,
    })
  })

  it.each([
    {
      body: [],
      message: "Google Drive about response must be an object.",
      shape: "a non-object root",
    },
    {
      body: { user: [] },
      message: "Google Drive about response user must be an object.",
      shape: "a non-object user",
    },
  ])("rejects an about response with $shape", async ({ body, message }) => {
    const client = createGoogleDriveClient({
      baseUrl: "https://drive.example.test",
      fetch: vi.fn<typeof fetch>(async () => Response.json(body)),
    })

    const error = await Effect.runPromise(
      Effect.flip(
        client.getCurrentUserEffect({
          accessToken: "access_token_test",
        })
      )
    )

    expect(error).toBeInstanceOf(ConnectorsProviderError)
    expect(error).toMatchObject({
      code: "GOOGLE_DRIVE_INVALID_RESPONSE",
      message,
      operation: "health",
      providerId: "google_drive",
      retryable: false,
    })
  })

  it("exports native files as bytes", async () => {
    const requests: Array<{ readonly init?: RequestInit; readonly url: string }> = []
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      requests.push({
        init,
        url: readFetchInputUrl(input),
      })

      return new Response("Security policy text", {
        headers: {
          "content-type": "text/plain; charset=utf-8",
        },
        status: 200,
      })
    })
    const client = createGoogleDriveClient({
      baseUrl: "https://drive.example.test",
      fetch: fetchMock,
    })

    const content = await Effect.runPromise(
      client.exportFileEffect(
        {
          accessToken: "access_token_test",
        },
        {
          fileId: "drive_doc_1",
          mimeType: "text/plain",
        }
      )
    )

    const requestUrl = new URL(requests[0]?.url ?? "")

    expect(requestUrl.pathname).toBe("/drive/v3/files/drive_doc_1/export")
    expect(requestUrl.searchParams.get("mimeType")).toBe("text/plain")
    expect(content.contentType).toBe("text/plain; charset=utf-8")
    expect(new TextDecoder().decode(content.bytes)).toBe("Security policy text")
  })

  it("maps Drive HTTP errors into typed retryable provider errors", async () => {
    const client = createGoogleDriveClient({
      baseUrl: "https://drive.example.test",
      fetch: vi.fn<typeof fetch>(
        async () =>
          new Response(
            JSON.stringify({
              error: {
                message: "Rate limit exceeded.",
              },
            }),
            {
              headers: {
                "content-type": "application/json",
              },
              status: 429,
            }
          )
      ),
    })

    const error = await Effect.runPromise(
      Effect.flip(
        client.listFilesEffect(
          {
            accessToken: "access_token_test",
          },
          {}
        )
      )
    )

    expect(error).toBeInstanceOf(ConnectorsProviderError)
    expect(error).toMatchObject({
      code: "GOOGLE_DRIVE_RATE_LIMITED",
      message: "Rate limit exceeded.",
      operation: "sync",
      providerId: "google_drive",
      retryable: true,
    })
  })

  it("maps revoked credentials and invalid cursors into non-retryable provider errors", async () => {
    const responses = [
      new Response(
        JSON.stringify({
          error: {
            message: "Invalid Credentials",
          },
        }),
        {
          headers: {
            "content-type": "application/json",
          },
          status: 401,
        }
      ),
      new Response(
        JSON.stringify({
          error: {
            errors: [
              {
                reason: "invalidPageToken",
              },
            ],
            message: "Invalid page token.",
          },
        }),
        {
          headers: {
            "content-type": "application/json",
          },
          status: 400,
        }
      ),
    ]
    const client = createGoogleDriveClient({
      baseUrl: "https://drive.example.test",
      fetch: vi.fn<typeof fetch>(async () => {
        const response = responses.shift()

        if (!response) {
          throw new Error("Missing test response.")
        }

        return response
      }),
    })

    const credentialError = await Effect.runPromise(
      Effect.flip(
        client.getCurrentUserEffect({
          accessToken: "access_token_test",
        })
      )
    )
    const cursorError = await Effect.runPromise(
      Effect.flip(
        client.listFilesEffect(
          {
            accessToken: "access_token_test",
          },
          {
            pageToken: "bad_page",
          }
        )
      )
    )

    expect(credentialError).toMatchObject({
      code: "GOOGLE_DRIVE_CREDENTIAL_REVOKED",
      operation: "health",
      retryable: false,
    })
    expect(cursorError).toMatchObject({
      code: "GOOGLE_DRIVE_CURSOR_INVALID",
      operation: "sync",
      retryable: false,
    })
  })

  it("maps transport failures into retryable provider errors", async () => {
    const client = createGoogleDriveClient({
      baseUrl: "https://drive.example.test",
      fetch: vi.fn<typeof fetch>(async () => {
        throw new Error("socket closed")
      }),
    })

    const error = await Effect.runPromise(
      Effect.flip(
        client.getCurrentUserEffect({
          accessToken: "access_token_test",
        })
      )
    )

    expect(error).toBeInstanceOf(ConnectorsProviderError)
    expect(error).toMatchObject({
      code: "GOOGLE_DRIVE_CLIENT_ERROR",
      message: "socket closed",
      operation: "health",
      providerId: "google_drive",
      retryable: true,
    })
  })
})
