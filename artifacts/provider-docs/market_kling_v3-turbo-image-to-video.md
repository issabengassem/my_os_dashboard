# Kling - V3 Turbo Image to Video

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
      summary: Kling - V3 Turbo Image to Video
      deprecated: false
      description: >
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
      operationId: kling-v3-turbo-image-to-video
      tags:
        - docs/en/Market/Video Models/Kling
      parameters: []
      requestBody:
        content:
          application/json:
            schema:
              type: object
              required:
                - model
                - input
              properties:
                model:
                  type: string
                  description: |-
                    The model name to use for generation. Required field.

                    - Must be `kling/v3-turbo-image-to-video` for this endpoint
                  enum:
                    - kling/v3-turbo-image-to-video
                  default: kling/v3-turbo-image-to-video
                  x-apidog-enum:
                    - value: kling/v3-turbo-image-to-video
                      name: ''
                      description: ''
                  examples:
                    - kling/v3-turbo-image-to-video
                callBackUrl:
                  type: string
                  format: uri
                  description: >-
                    The URL to receive generation task completion updates.
                    Optional but recommended for production use.


                    - System will POST task status and results to this URL when
                    generation completes

                    - Callback includes generated content URLs and task
                    information

                    - Your callback endpoint should accept POST requests with
                    JSON payload containing results

                    - Alternatively, use the Get Task Details endpoint to poll
                    task status

                    - To ensure callback security, see [Webhook Verification
                    Guide](/common-api/webhook-verification) for signature
                    verification implementation
                  examples:
                    - https://your-domain.com/api/callback
                input:
                  type: object
                  description: Input parameters for the generation task
                  properties:
                    prompt:
                      type: string
                      description: >-
                        The text prompt describing the video to generate (Max
                        length: 2500 characters)
                      maxLength: 2500
                      examples:
                        - >-
                          Outdoor terrace of a European villa, by a dining table
                          with a blue and white checkered tablecloth, a young
                          white woman in a blue and white striped short-sleeve
                          shirt and khaki shorts, with a brown belt, sits
                          barefoot, opposite a young white man in a white
                          T-shirt.The camera zooms in, the woman swirls the
                          juice in a glass, her eyes looking at the distant
                          woods, and says, "These trees will turn yellow in a
                          month, won't they?"Close-up of the man, he lowers his
                          head and says, "But they'll be green again next
                          summer."Then the woman turns her head, smiles at the
                          man opposite, and says, "Are you always this
                          optimistic? Or just about summer?"Then the man lifts
                          his head, looks at the woman and says, "Only about
                          summers with you."
                    image_urls:
                      type: array
                      items:
                        type: string
                        format: uri
                      description: >-
                        URL of the image to be used for the video (File URL
                        after upload, not file content; Accepted types:
                        image/jpeg, image/png; Max size: 10.0MB)
                      examples:
                        - - >-
                            https://static.aiquickdraw.com/tools/example/1770688028208_jxcvxCQm.png
                    duration:
                      type: string
                      description: |-
                        The duration of the generated video in seconds
                        Optional duration: 3s - 15s
                      default: '5'
                      examples:
                        - '5'
                    resolution:
                      type: string
                      description: Resolution of the generated video (720p or 1080p)
                      enum:
                        - 720p
                        - 1080p
                      x-apidog-enum:
                        - value: 720p
                          name: ''
                          description: ''
                        - value: 1080p
                          name: ''
                          description: ''
                      default: 720p
                      examples:
                        - 720p
                  required:
                    - prompt
                    - image_urls
                    - duration
                    - resolution
                  x-apidog-orders:
                    - prompt
                    - image_urls
                    - duration
                    - resolution
                  x-apidog-ignore-properties: []
              x-apidog-orders:
                - model
                - callBackUrl
                - input
              x-apidog-ignore-properties: []
            example:
              model: kling/v3-turbo-image-to-video
              input:
                image_urls:
                  - >-
                    https://static.aiquickdraw.com/tools/example/1770688028208_jxcvxCQm.png
                prompt: >-
                  Outdoor terrace of a European villa, by a dining table with a
                  blue and white checkered tablecloth, a young white woman in a
                  blue and white striped short-sleeve shirt and khaki shorts,
                  with a brown belt, sits barefoot, opposite a young white man
                  in a white T-shirt.


                  The camera zooms in, the woman swirls the juice in a glass,
                  her eyes looking at the distant woods, and says, "These trees
                  will turn yellow in a month, won't they?"


                  Close-up of the man, he lowers his head and says, "But they'll
                  be green again next summer."


                  Then the woman turns her head, smiles at the man opposite, and
                  says, "Are you always this optimistic? Or just about summer?"


                  Then the man lifts his head, looks at the woman and says,
                  "Only about summers with you."
                duration: '5'
                resolution: 720p
      responses:
        '200':
          description: Request successful
          content:
            application/json:
              schema:
                allOf:
                  - $ref: '#/components/schemas/response%20not%20with%20recordId'
                  - type: object
                    properties:
                      data:
                        type: object
                        properties:
                          taskId:
                            type: string
                            description: >-
                              Task ID, can be used with Get Task Details
                              endpoint to query task status
                            examples:
                              - task_kling_1765187759663
                        x-apidog-orders:
                          - taskId
                        x-apidog-ignore-properties: []
                    x-apidog-orders:
                      - data
                    x-apidog-ignore-properties: []
              example:
                code: 200
                msg: success
                data:
                  taskId: task_kling_1765187759663
          headers: {}
          x-apidog-name: ''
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
      callbacks:
        videoTaskCompleted:
          '{request.body#/callBackUrl}':
            post:
              description: >-
                The system sends this callback when the
                `kling/v3-turbo-image-to-video` task succeeds or fails.
              requestBody:
                required: true
                content:
                  application/json:
                    schema:
                      type: object
                      required:
                        - code
                        - msg
                        - data
                      properties:
                        code:
                          type: integer
                          description: >-
                            Unified callback code: 200 for success, 501 for
                            failure.
                          enum:
                            - 200
                            - 501
                        msg:
                          type: string
                          description: Unified callback message.
                          enum:
                            - Playground task completed successfully.
                            - Playground task failed.
                        data:
                          type: object
                          required:
                            - taskId
                            - model
                            - state
                            - param
                            - resultJson
                            - failCode
                            - failMsg
                          properties:
                            taskId:
                              type: string
                              description: The unique task identifier.
                            model:
                              type: string
                              description: The model used for the task.
                              enum:
                                - kling/v3-turbo-image-to-video
                            state:
                              type: string
                              description: Terminal task state.
                              enum:
                                - success
                                - fail
                            param:
                              type: string
                              description: >-
                                JSON string containing the submitted task
                                parameters.
                            resultJson:
                              type: string
                              nullable: true
                              description: >-
                                JSON string containing resultUrls,
                                firstFrameUrl, lastFrameUrl, or resultObject
                                when successful. Null when failed.
                            failCode:
                              type: string
                              nullable: true
                              description: Null when successful; failure code when failed.
                            failMsg:
                              type: string
                              nullable: true
                              description: >-
                                Null when successful; failure message when
                                failed.
                            costTime:
                              type: integer
                              format: int64
                              description: >-
                                Task processing time. Present on successful
                                callbacks.
                            completeTime:
                              type: integer
                              format: int64
                              description: Task completion timestamp.
                            createTime:
                              type: integer
                              format: int64
                              description: Task creation timestamp.
                            updateTime:
                              type: integer
                              format: int64
                              description: Task update timestamp.
                            creditsConsumed:
                              type: number
                              description: >-
                                Credits consumed by the task. Present on
                                successful callbacks.
                    examples:
                      success:
                        summary: Task completed successfully
                        value:
                          code: 200
                          msg: Playground task completed successfully.
                          data:
                            taskId: task_example_video_webhook_001
                            model: kling/v3-turbo-image-to-video
                            state: success
                            param: >-
                              {"input":"{\"image_urls\":[\"https://example.com/input-image.jpg\"],\"prompt\":\"Outdoor
                              terrace of a European villa, by a dining table
                              with a blue and white checkered tablecloth, a
                              young white
                              woma...\",\"duration\":\"5\",\"resolution\":\"720p\"}","callBackUrl":"https://example.com/callback","model":"kling/v3-turbo-image-to-video"}
                            resultJson: >-
                              {"resultUrls":["https://example.com/generated-video.mp4"]}
                            failCode: null
                            failMsg: null
                            costTime: 12
                            completeTime: 1234567890
                            createTime: 1234560000
                            updateTime: 1234567890
                            creditsConsumed: 1.23
                      failure:
                        summary: Task failed
                        value:
                          code: 501
                          msg: Playground task failed.
                          data:
                            taskId: task_example_video_webhook_001
                            model: kling/v3-turbo-image-to-video
                            state: fail
                            param: >-
                              {"input":"{\"image_urls\":[\"https://example.com/input-image.jpg\"],\"prompt\":\"Outdoor
                              terrace of a European villa, by a dining table
                              with a blue and white checkered tablecloth, a
                              young white
                              woma...\",\"duration\":\"5\",\"resolution\":\"720p\"}","callBackUrl":"https://example.com/callback","model":"kling/v3-turbo-image-to-video"}
                            failCode: GENERATION_FAILED
                            failMsg: The generation task failed.
              responses:
                '200':
                  description: Callback received successfully.
                  content:
                    application/json:
                      schema:
                        type: object
                        properties:
                          code:
                            type: integer
                            example: 200
                          msg:
                            type: string
                            example: success
                      example:
                        code: 200
                        msg: success
      x-apidog-folder: docs/en/Market/Video Models/Kling
      x-apidog-status: released
      x-run-in-apidog: https://app.apidog.com/web/project/1184766/apis/api-38108028-run
components:
  schemas:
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
