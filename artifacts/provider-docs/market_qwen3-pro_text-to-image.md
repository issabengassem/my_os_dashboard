# Qwen3 Pro Text to Image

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
      summary: Qwen3 Pro Text to Image
      deprecated: false
      description: >-
        ## Create Task


        Use this endpoint to create a new text-to-image generation task from a
        positive prompt.


        - Supported resolutions: `1K` and `2K`.

        - Supported image sizes: `1:1`, `3:2`, `2:3`, `4:3`, `3:4`, `16:9`,
        `9:16`, and `21:9`. 

        - Supported output formats: `png` and `jpeg`. Default: `png`.

        - Intelligent prompt rewriting is enabled by default to improve results
        from simple prompts.


        <Card title="Get Task Details" icon="lucide-search"
        href="/market/common/get-task-detail">
          After submission, use the unified query endpoint to check task progress and retrieve results
        </Card>


        ::: tip[]

        For production use, we recommend providing the `callBackUrl` parameter
        so your service can receive completion notifications instead of polling
        for task status.

        :::


        ## Related Resources


        <CardGroup cols={2}>
          <Card title="Model Marketplace" icon="lucide-store" href="/market/quickstart">
            Explore all available models and capabilities
          </Card>
          <Card title="Common API" icon="lucide-cog" href="/common-api/get-account-credits">
            Check account credits and usage
          </Card>
        </CardGroup>
      operationId: qwen3-pro-text-to-image
      tags:
        - docs/en/Market/Image    Models/Qwen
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
                  description: >-
                    The model name used for generation. This field is required.
                    This endpoint must use the `qwen3/pro-text-to-image` model.
                  enum:
                    - qwen3/pro-text-to-image
                  default: qwen3/pro-text-to-image
                  examples:
                    - qwen3/pro-text-to-image
                  x-apidog-enum:
                    - value: qwen3/pro-text-to-image
                      name: ''
                      description: ''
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
                  description: Input parameters for the text-to-image generation task.
                  required:
                    - prompt
                  properties:
                    prompt:
                      type: string
                      description: >-
                        The positive prompt that describes the image content,
                        style, and composition you want to generate or edit.
                        Both Chinese and English are supported.
                      minLength: 0
                      maxLength: 5000
                      examples:
                        - >-
                          A futuristic city at sunset, cinematic lighting, ultra
                          detailed.
                    resolution:
                      type: string
                      enum:
                        - 1K
                        - 2K
                      description: The output image resolution.
                      examples:
                        - 1K
                    image_size:
                      type: string
                      description: 'The output image size. '
                      enum:
                        - '1:1'
                        - '3:2'
                        - '2:3'
                        - '4:3'
                        - '3:4'
                        - '16:9'
                        - '9:16'
                        - '21:9'
                      default: '16:9'
                      examples:
                        - '1:1'
                    output_format:
                      type: string
                      enum:
                        - png
                        - jpeg
                      default: png
                      description: The generated image format.
                      examples:
                        - png
                    prompt_extend:
                      type: boolean
                      default: true
                      description: >-
                        Whether to enable intelligent prompt rewriting. Default:
                        true (recommended). When enabled, the model optimizes
                        the positive prompt, which significantly improves
                        results for simple descriptions.
                      examples:
                        - true
                    nsfw_checker:
                      type: boolean
                      default: false
                      description: >-
                        Whether to enable content filtering. Optional. Defaults
                        to false. When set to false, content filtering is
                        disabled and all results are returned directly by the
                        model. Note: Content filtering cannot guarantee that all
                        inappropriate content will be detected. If the filtering
                        results do not meet your requirements, you must
                        implement additional content moderation measures.
                      examples:
                        - false
                    negative_prompt:
                      type: string
                      minLength: 0
                      maxLength: 5000
                      description: >-
                        The negative prompt that describes content you do not
                        want to appear in the image.
                      examples:
                        - blurry, low quality, distorted
                    seed:
                      type: integer
                      minimum: 0
                      maximum: 2147483647
                      default: 1
                      description: >-
                        The random seed. Value range: [0, 2147483647]. A fixed
                        seed helps maintain relatively stable results.
                      examples:
                        - 1
                  x-apidog-orders:
                    - prompt
                    - resolution
                    - image_size
                    - output_format
                    - prompt_extend
                    - negative_prompt
                    - seed
                    - nsfw_checker
              x-apidog-orders:
                - model
                - callBackUrl
                - input
            example:
              model: qwen3/pro-text-to-image
              callBackUrl: https://your-domain.com/api/callback
              input:
                prompt: >-
                  A futuristic city at sunset, cinematic lighting, ultra
                  detailed.
                resolution: 1K
                image_size: '1:1'
                output_format: png
                prompt_extend: true
                nsfw_checker: false
                negative_prompt: blurry, low quality, distorted
                seed: 1
      responses:
        '200':
          description: Request successful
          content:
            application/json:
              schema:
                allOf:
                  - type: object
                    properties: {}
                  - type: object
                    properties:
                      data:
                        type: object
                        properties:
                          taskId:
                            type: string
                            description: Task ID used to query task status and results.
                            examples:
                              - task_qwen3_1765180586443
                        x-apidog-orders:
                          - taskId
                    x-apidog-orders:
                      - data
              example:
                code: 200
                msg: success
                data:
                  taskId: task_qwen3_1765180586443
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
        onImageGenerated:
          '{$request.body#/callBackUrl}':
            post:
              summary: Image Generation Callback
              description: >-
                When the image generation task is completed, the system sends
                the result to your callback URL via a POST request.
              requestBody:
                required: true
                content:
                  application/json:
                    schema:
                      type: object
                      properties:
                        code:
                          type: integer
                          description: >-
                            Status code


                            - **200**: Success - Image generation task completed
                            successfully

                            - **400**: Invalid request parameters or
                            contentviolates policy

                            - **500**: Internal error. Please try again later.

                            - **501**: Failed - Image generation task failed
                          enum:
                            - 200
                            - 400
                            - 500
                            - 501
                        msg:
                          type: string
                          description: Status message
                          example: Playground task completed successfully.
                        data:
                          type: object
                          properties:
                            completeTime:
                              type: integer
                              format: int64
                              description: >-
                                Task completion time, represented as a Unix
                                timestamp in milliseconds
                              example: 1786435601000
                            costTime:
                              type: integer
                              description: Task duration in seconds
                              example: 69
                            createTime:
                              type: integer
                              format: int64
                              description: >-
                                Task creation time, represented as a Unix
                                timestamp in milliseconds
                              example: 1786435532000
                            creditsConsumed:
                              type: number
                              format: double
                              description: Number of credits consumed by the task
                              example: 6.4
                            model:
                              type: string
                              description: Image generation model used for the task
                              example: qwen3/pro-text-to-image
                            param:
                              type: string
                              description: >-
                                Parameters submitted when creating the task, in
                                JSON string format
                              example: >-
                                {"input":"{\"output_format\":\"png\",\"seed\":1,\"image_size\":\"1:1\",\"prompt_extend\":true,\"negative_prompt\":\"blurry,
                                low quality, distorted\",\"prompt\":\"A
                                futuristic city at sunset, with cinematic
                                lighting and
                                richdetails.\",\"resolution\":\"1K\",\"nsfw_checker\":false}","callBackUrl":"https://webhook.uutool.cn/5f723555-ec59-4b8f-8feb-bed810982785","model":"qwen3/pro-text-to-image"}
                            resultJson:
                              type: string
                              description: >-
                                Image generation result in JSON string format.
                                resultUrls contains the list of generated image
                                URLs.
                              example: >-
                                {"resultUrls":["https://tempfile.aiquickdraw.com/qwen3/1786435599582-qjumky2p3s.png"]}
                            state:
                              type: string
                              description: Task status
                              enum:
                                - success
                                - fail
                              example: success
                            taskId:
                              type: string
                              description: Task ID
                              example: 5da7fb31a9784f0319df97783d8d32f7
                            updateTime:
                              type: integer
                              format: int64
                              description: >-
                                Last task update time, represented as a Unix
                                timestamp in milliseconds
                              example: 1786435601000
              responses:
                '200':
                  description: Callback received successfully
      x-apidog-folder: docs/en/Market/Image    Models/Qwen
      x-apidog-status: released
      x-run-in-apidog: https://app.apidog.com/web/project/1184766/apis/api-40459290-run
components:
  schemas: {}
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
