# Qwen 2.1 - Text to Image

## OpenAPI Specification

```yaml
openapi: 3.0.1
info:
  title: ''
  description: ''
  version: 1.0.0
paths:
  /api/v1/jobs/createTask:
    post:
      summary: Qwen 2.1 - Text to Image
      deprecated: false
      description: >-
        ## Query Task Status


        After submitting a task, use the unified query endpoint to check
        progress and retrieve results:


        <Card title="Get Task Details" icon="lucide-search"
        href="/market/common/get-task-detail">
          Learn how to query task status and retrieve generation results
        </Card>


        ::: tip[]

        For production use, we recommend using the `callBackUrl` parameter to
        receive automatic notifications when generation completes, rather than
        polling the status endpoint.

        :::


        ## Related Resources


        <CardGroup cols={2}>
          <Card title="Market Overview" icon="lucide-store" href="/market/quickstart">
            Explore all available models
          </Card>
          <Card title="Common API" icon="lucide-cog" href="/common-api/get-account-credits">
            Check credits and account usage
          </Card>
        </CardGroup>
      operationId: playground_349
      tags:
        - docs/en/Market/Image    Models/Qwen
      parameters: []
      requestBody:
        content:
          application/json:
            schema:
              type: object
              additionalProperties: false
              required:
                - model
                - input
              properties:
                model:
                  type: string
                  enum:
                    - qwen2-1/text-to-image
                  default: qwen2-1/text-to-image
                  description: >-
                    The model name used for generation. This endpoint must use
                    `qwen2-1/text-to-image`.
                callBackUrl:
                  type: string
                  format: uri
                  description: >-
                    Callback URL for task completion notifications. Optional
                    parameter. If provided, the system will send a POST request
                    to this URL when the task completes, whether it succeeds or
                    fails. If omitted, no callback notification will be sent.
                  examples:
                    - https://your-domain.com/api/callback
                input:
                  type: object
                  additionalProperties: false
                  description: Input parameters for the text-to-image generation task.
                  properties:
                    prompt:
                      type: string
                      description: >-
                        The prompt that describes the image content, style and
                        composition you want to generate. Required. Any language
                        is supported, up to 5000 characters; longer input
                        returns 422.
                      minLength: 1
                      maxLength: 5000
                      examples:
                        - >-
                          A corgi wearing a yellow rain hat sitting on stone
                          steps after the rain, shallow depth of field
                    aspect_ratio:
                      type: string
                      description: >-
                        The output aspect ratio. Default `1:1`. The actual pixel
                        size also depends on `resolution` — see the aspect ratio
                        table above for the exact dimensions of each
                        combination.
                      enum:
                        - '1:1'
                        - '4:3'
                        - '3:4'
                        - '3:2'
                        - '2:3'
                        - '16:9'
                        - '9:16'
                        - '21:9'
                        - '9:21'
                      default: '1:1'
                      examples:
                        - '1:1'
                      x-apidog-enum:
                        - value: '1:1'
                          name: ''
                          description: ''
                        - value: '4:3'
                          name: ''
                          description: ''
                        - value: '3:4'
                          name: ''
                          description: ''
                        - value: '3:2'
                          name: ''
                          description: ''
                        - value: '2:3'
                          name: ''
                          description: ''
                        - value: '16:9'
                          name: ''
                          description: ''
                        - value: '9:16'
                          name: ''
                          description: ''
                        - value: '21:9'
                          name: ''
                          description: ''
                        - value: '9:21'
                          name: ''
                          description: ''
                    resolution:
                      type: string
                      enum:
                        - 1K
                        - 2K
                      description: >-
                        The output resolution tier. `1K` is the faster option at
                        roughly 7-12 seconds; `2K` produces four times the
                        pixels and takes roughly 30-55 seconds. Only `1K` and
                        `2K` are accepted — any other value, including `4K`,
                        returns 422.
                      default: 1K
                      examples:
                        - 1K
                    background:
                      type: string
                      enum:
                        - opaque
                        - transparent
                      description: >-
                        Background type. transparent outputs a PNG or WebP with
                        a real alpha channel and cannot be used with JPEG. When
                        using transparent, describe only the subject — prompts
                        that mention a background, scene, surface, etc. may
                        produce a non-transparent result.
                      default: opaque
                      examples:
                        - opaque
                    output_format:
                      type: string
                      enum:
                        - png
                        - webp
                        - jpeg
                      description: >-
                        The output image format. `png` (default) and `webp` both
                        carry an alpha channel and can be used with `background:
                        transparent`. `jpeg` has no alpha channel and cannot be
                        combined with a transparent background.
                      default: png
                      examples:
                        - png
                    enhance_prompt:
                      type: boolean
                      description: >-
                        Rewrites the prompt into a fuller scene description
                        before generating, which noticeably improves quality.
                        Enabled by default (also when the parameter is omitted);
                        pass false to turn it off.
                      default: true
                      examples:
                        - false
                    seed:
                      type: integer
                      description: >-
                        The random seed. Omit it to generate with a random seed;
                        the seed actually used is returned with the result.
                        Passing the same seed together with the same prompt and
                        parameters reproduces the same image within the same
                        service version.
                      examples:
                        - 20260921
                    nsfw_checker:
                      type: boolean
                      description: >-
                        Defaults to false. You can set it to false based on your
                        needs. If set to false, our content filtering will be
                        disabled, and all results will be returned directly by
                        the model itself.

                        Note: There is no guarantee that everything can be
                        filtered out; if you are not satisfied with the results,
                        you will need to make your own arrangements.
                  required:
                    - prompt
                  x-apidog-orders:
                    - prompt
                    - aspect_ratio
                    - resolution
                    - background
                    - output_format
                    - enhance_prompt
                    - seed
                    - 01M33FVH063Z39SG30K69YS2JP
                  x-apidog-refs:
                    01M33FVH063Z39SG30K69YS2JP:
                      $ref: '#/components/schemas/nsfw_checker'
                  x-apidog-ignore-properties:
                    - nsfw_checker
              x-apidog-orders:
                - model
                - callBackUrl
                - input
              x-apidog-ignore-properties: []
            example:
              model: qwen2-1/text-to-image
              callBackUrl: https://your-domain.com/api/callback
              input:
                prompt: >-
                  A corgi wearing a yellow rain hat sitting on stone steps after
                  the rain, shallow depth of field
                aspect_ratio: '16:9'
                resolution: 1K
                background: opaque
                output_format: png
                enhance_prompt: true
                seed: 20260921
      responses:
        '200':
          description: Request successful
          content:
            application/json:
              schema:
                type: object
                properties:
                  code:
                    type: integer
                    description: >-
                      Response Status Codes


                      200: Success - The request was successfully processed.


                      401: Unauthorized - Insufficient or invalid authentication
                      credentials.


                      402: Insufficient Quota - The account has insufficient
                      quota to perform this operation.


                      404: Not Found - The requested resource or interface does
                      not exist.


                      422: Validation Error - The request parameters failed the
                      validation check.


                      429: Request Restricted - The request frequency limit for
                      this resource has been exceeded.


                      433: Request Limit - The subkey usage exceeded the limit.


                      455: Service Unavailable - The system is currently under
                      maintenance.


                      500: Server Error - An unexpected error occurred while
                      processing the request.


                      501: Generation Failed - The content generation task
                      failed.


                      505: Feature Disabled - The requested feature is currently
                      disabled.
                    enum:
                      - 200
                      - 401
                      - 402
                      - 404
                      - 422
                      - 429
                      - 433
                      - 455
                      - 500
                      - 501
                      - 505
                  msg:
                    type: string
                    description: Response message, error description upon failure
                    examples:
                      - success
                  data:
                    type: object
                    required:
                      - taskId
                    properties:
                      taskId:
                        type: string
                        description: >-
                          The task ID can be used with the "Get Task Details"
                          endpoint to query the task status.
                        examples:
                          - dc1928bfcbc77cb6c85f3359a9c718b3
                    x-apidog-orders:
                      - taskId
                    x-apidog-ignore-properties: []
                title: response not with recordId
                x-apidog-orders:
                  - 01M31DTMBK2FVZ5RQHM8WRQX68
                x-apidog-refs:
                  01M31DTMBK2FVZ5RQHM8WRQX68:
                    $ref: '#/components/schemas/response%20not%20with%20recordId'
                required:
                  - data
                x-apidog-ignore-properties:
                  - code
                  - msg
                  - data
              example:
                code: 200
                msg: success
                data:
                  taskId: task_qwen21_1769000000000
          headers: {}
          x-apidog-name: 成功
      security:
        - BearerAuth: []
          x-apidog:
            schemeGroups:
              - id: kn8M4YUlc5i0A0179ezwx
                schemeIds:
                  - BearerAuth
            required: true
            use:
              id: kn8M4YUlc5i0A0179ezwx
            scopes:
              kn8M4YUlc5i0A0179ezwx:
                BearerAuth: []
      x-apidog-folder: docs/en/Market/Image    Models/Qwen
      x-apidog-status: released
      x-run-in-apidog: https://app.apidog.com/web/project/1184766/apis/api-43923408-run
components:
  schemas:
    nsfw_checker:
      type: object
      properties:
        nsfw_checker:
          type: boolean
          description: >-
            Defaults to false. You can set it to false based on your needs. If
            set to false, our content filtering will be disabled, and all
            results will be returned directly by the model itself.

            Note: There is no guarantee that everything can be filtered out; if
            you are not satisfied with the results, you will need to make your
            own arrangements.
      x-apidog-orders:
        - nsfw_checker
      x-apidog-ignore-properties: []
      x-apidog-folder: ''
    response not with recordId:
      type: object
      required:
        - data
      properties:
        code:
          type: integer
          description: >-
            Response Status Codes


            200: Success - The request was successfully processed.


            401: Unauthorized - Insufficient or invalid authentication
            credentials.


            402: Insufficient Quota - The account has insufficient quota to
            perform this operation.


            404: Not Found - The requested resource or interface does not exist.


            422: Validation Error - The request parameters failed the validation
            check.


            429: Request Restricted - The request frequency limit for this
            resource has been exceeded.


            433: Request Limit - The subkey usage exceeded the limit.


            455: Service Unavailable - The system is currently under
            maintenance.


            500: Server Error - An unexpected error occurred while processing
            the request.


            501: Generation Failed - The content generation task failed.


            505: Feature Disabled - The requested feature is currently disabled.
          enum:
            - 200
            - 401
            - 402
            - 404
            - 422
            - 429
            - 433
            - 455
            - 500
            - 501
            - 505
        msg:
          type: string
          description: Response message, error description upon failure
          examples:
            - success
        data:
          type: object
          required:
            - taskId
          properties:
            taskId:
              type: string
              description: >-
                The task ID can be used with the "Get Task Details" endpoint to
                query the task status.
              examples:
                - dc1928bfcbc77cb6c85f3359a9c718b3
          x-apidog-orders:
            - taskId
          x-apidog-ignore-properties: []
      x-apidog-orders:
        - code
        - msg
        - data
      x-apidog-ignore-properties: []
      x-apidog-folder: ''
  securitySchemes:
    BearerAuth:
      type: bearer
      scheme: bearer
      bearerFormat: API Key
      description: >-
        All API requests require a Bearer Token. Add the header `Authorization:
        Bearer YOUR_API_KEY` to authenticate requests.
    BearerAuth1:
      type: bearer
      scheme: bearer
      bearerFormat: API Key
      description: >-
        所有 API 请求都需要 Bearer Token。请在请求头中添加 `Authorization: Bearer YOUR_API_KEY`
        进行身份验证。
servers:
  - url: https://api.kie.ai
    description: 正式环境
security:
  - BearerAuth: []
    x-apidog:
      schemeGroups:
        - id: kn8M4YUlc5i0A0179ezwx
          schemeIds:
            - BearerAuth
      required: true
      use:
        id: kn8M4YUlc5i0A0179ezwx
      scopes:
        kn8M4YUlc5i0A0179ezwx:
          BearerAuth: []

```
