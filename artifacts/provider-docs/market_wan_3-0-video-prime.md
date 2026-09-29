# Wan 3.0 - Video Prime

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
      summary: Wan 3.0 - Video Prime
      deprecated: false
      description: >-
        ## Create Task

        Generate video through Wan 3.0. The high-speed model uses
        model=wan/3-0-video-prime;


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
      operationId: wan-3-0-prime-video
      tags:
        - docs/en/Market/Video Models/Wan
      parameters: []
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                model:
                  type: string
                  description: >-
                    wan/3-0-video-prime is a high-speed model. The model name
                    used to generate videos. This field is required.


                    - This endpoint must be `wan/3-0-video-prime`
                  enum:
                    - wan/3-0-video-prime
                  x-apidog-enum:
                    - value: wan/3-0-video-prime
                      name: ''
                      description: ''
                  examples:
                    - wan/3-0-video-prime
                callBackUrl:
                  type: string
                  format: uri
                  description: >-
                    Callback URL for task completion notifications. This
                    parameter is optional. If provided, the system sends a POST
                    request to this URL when the task is completed, regardless
                    of whether it succeeds or fails. If not provided, no
                    callback notification is sent.
                input:
                  type: object
                  description: Parameters for Wan 3.0 video generation.
                  properties:
                    prompt:
                      type: string
                      maxLength: 20000
                      description: >-
                        Text prompt. Chinese and English are supported. Up to
                        20,000 characters; excess characters are truncated
                        automatically. Required for text-to-video; for other
                        modes, it is recommended to provide it together with
                        media. In reference mode, use Image1/Video1/Audio1 to
                        reference the provided materials.
                      examples:
                        - >-
                          A kitten running across a rooftop under the moonlight,
                          neon lights flickering in the distance, cinematic
                          quality, with smooth camera movement.
                    first_frame_url: &ref_0
                      description: >-
                        URL of the first-frame image. Up to 1 image, used
                        strictly as the first frame of the video. Used for
                        first-frame-to-video or first-and-last-frame-to-video
                        generation. Cannot be provided together with
                        `reference_*_urls`.

                        Formats: JPEG/JPG, PNG (transparency not supported),
                        BMP, WEBP; each side [240, 8000] px; aspect ratio ≤ 8:1;
                        ≤ 20MB.
                      type: object
                      properties: {}
                    last_frame_url: *ref_0
                    reference_image_urls:
                      type: array
                      maxItems: 10
                      items: *ref_0
                      description: >-
                        Reference images for all-purpose reference mode. Up to
                        10 images. Correspond to Image1, Image2, and so on in
                        the prompt according to array order. Same specifications
                        as `first_frame_url`. Cannot be provided together with
                        the first-frame or last-frame image.
                    reference_video_urls:
                      type: array
                      maxItems: 5
                      items: *ref_0
                      description: >-
                        Reference videos for all-purpose reference mode. Up to 5
                        videos. Each video must be 1–15s, with a combined
                        duration of ≤ 15s. Correspond to Video1, Video2, and so
                        on according to array order.

                        Formats: mp4, mov; each side [240, 4096] px; aspect
                        ratio ≤ 8:1; each file ≤ 100MB.

                        There is an additional output-side limit: the input
                        video duration plus `duration` cannot exceed 30 seconds.
                    reference_audio_urls:
                      type: array
                      maxItems: 5
                      items: *ref_0
                      description: >-
                        Reference audio files for all-purpose reference mode. Up
                        to 5 audio files. Each file must be 1–15s, with a
                        combined duration of ≤ 15s. Correspond to Audio1,
                        Audio2, and so on according to array order. Formats:
                        wav, mp3; ≤ 15MB. Even when used as the only media
                        input, it is still recommended to provide an image or
                        video together with it.
                    reference_file_urls:
                      type: array
                      maxItems: 1
                      items: *ref_0
                      description: >-
                        File-to-video generation. Up to 1 file. Cannot be
                        provided together with `reference_link_urls`, or with
                        the first-frame/last-frame image.

                        Formats:
                        docx/doc/xlsx/xls/pptx/ppt/pdf/txt/key/pages/numbers/md;
                        ≤ 100MB; pdf/docx/ppt/key/pages, etc. ≤ 50 pages.
                    reference_link_urls:
                      type: array
                      maxItems: 1
                      items: *ref_0
                      description: >-
                        Link-to-video generation. Up to 1 publicly accessible
                        webpage that does not require login. Cannot be provided
                        together with `reference_file_urls`, or with the
                        first-frame/last-frame image.
                    resolution:
                      type: string
                      enum:
                        - 480P
                        - 720P
                        - 1080P
                      default: 1080P
                      description: 'Output resolution level. Default: **1080P**.'
                    aspect_ratio:
                      type: string
                      enum:
                        - adaptive
                        - '16:9'
                        - '4:3'
                        - '1:1'
                        - '3:4'
                        - '9:16'
                      default: adaptive
                      description: >-
                        Output aspect ratio. `adaptive` (default) automatically
                        selects the aspect ratio based on the input materials
                        and intent.
                    duration:
                      type: integer
                      default: 5
                      description: >-
                        Output video duration in seconds. Default: 5. When there
                        is no video input, the value must be within [2, 30].
                        When reference videos are provided: input video duration
                        plus output duration ≤ 30. Pass `-1` to use an
                        intelligent duration determined by the model.
                      examples:
                        - 5
                    audio:
                      type: boolean
                      default: true
                      description: >-
                        Whether the output video includes an audio track.
                        Default: true.
                    seed:
                      type: integer
                      minimum: 0
                      maximum: 2147483647
                      description: >-
                        Random seed used to reproduce results. If omitted, a
                        random seed is used.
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
                  x-apidog-orders:
                    - prompt
                    - first_frame_url
                    - last_frame_url
                    - reference_image_urls
                    - reference_video_urls
                    - reference_audio_urls
                    - reference_file_urls
                    - reference_link_urls
                    - resolution
                    - aspect_ratio
                    - duration
                    - audio
                    - seed
                    - 01M0SDDSG65V9WGBNR1QP3K0HN
                  x-apidog-refs:
                    01M0SDDSG65V9WGBNR1QP3K0HN:
                      $ref: '#/components/schemas/nsfw_checker'
                  x-apidog-ignore-properties:
                    - nsfw_checker
              x-apidog-refs: {}
              x-apidog-orders:
                - model
                - callBackUrl
                - input
              required:
                - model
                - input
              x-apidog-ignore-properties: []
            examples:
              '1':
                value:
                  model: wan/3-0-video-prime
                  callBackUrl: https://your-domain.com/api/callback
                  input:
                    prompt: >-
                      Under the moonlight, a little cat is running on the roof.
                      In the distance, the neon lights are flashing, giving a
                      cinematic feel. The camera movement is smooth.
                    resolution: 480P
                    aspect_ratio: adaptive
                    duration: 5
                    audio: true
                summary: Text to Video
              '2':
                value:
                  model: wan/3-0-video-prime
                  callBackUrl: https://your-domain.com/api/callback
                  input:
                    prompt: >-
                      The graffiti teenager emerged from the concrete wall,
                      rapping under the night-time railway bridge, with a
                      cinematic atmosphere.
                    first_frame_url: https://example.com/first-frame.png
                    resolution: 720P
                    aspect_ratio: adaptive
                    duration: 5
                    audio: true
                summary: First frame to Video
              '3':
                value:
                  model: wan/3-0-video-prime
                  callBackUrl: https://your-domain.com/api/callback
                  input:
                    prompt: >-
                      The young girl's expression changed from a smile to a wide
                      laugh. The camera slowly moved in, and the lighting
                      shifted from a cool tone to a warm tone.
                    first_frame_url: https://example.com/first-frame.jpg
                    last_frame_url: https://example.com/last-frame.jpg
                    resolution: 1080P
                    aspect_ratio: adaptive
                    duration: 8
                    audio: true
                    seed: 12345
                summary: First and last frames to Video
              '4':
                value:
                  model: wan/3-0-video-prime
                  callBackUrl: https://your-domain.com/api/callback
                  input:
                    prompt: >-
                      Video 1 holds image 3 and is playing a song on the chair
                      in image 4. Image 1 holds image 2 and passes through Video
                      1, placing image 2 on the table.
                    reference_image_urls:
                      - https://example.com/character.jpg
                      - https://example.com/object.png
                      - https://example.com/prop.png
                      - https://example.com/background.png
                    reference_video_urls:
                      - https://example.com/role.mp4
                    reference_audio_urls:
                      - https://example.com/voice.mp3
                    resolution: 720P
                    aspect_ratio: adaptive
                    duration: 5
                    audio: true
                summary: Reference to Video
              '5':
                value:
                  model: wan/3-0-video-prime
                  callBackUrl: https://your-domain.com/api/callback
                  input:
                    prompt: >-
                      Based on this product presentation PPT, create an
                      advertisement video for an ultra-minimalist tech-style
                      smart glasses.
                    reference_file_urls:
                      - https://example.com/product.pptx
                    resolution: 480P
                    aspect_ratio: adaptive
                    duration: 10
                    audio: true
                summary: File to Video
              '6':
                value:
                  model: wan/3-0-video-prime
                  callBackUrl: https://your-domain.com/api/callback
                  input:
                    prompt: >-
                      Based on the content of this public webpage, create a
                      concise product introduction video.
                    reference_link_urls:
                      - https://example.com/article
                    resolution: 720P
                    aspect_ratio: '16:9'
                    duration: 8
                    audio: true
                summary: Link to Video
      responses:
        '200':
          description: 请求成功
          content:
            application/json:
              schema:
                allOf:
                  - type: object
                    properties:
                      code:
                        type: integer
                        description: >-
                          Response Status Codes


                          200: Success - The request was successfully processed.


                          401: Unauthorized - Insufficient or invalid
                          authentication credentials.


                          402: Insufficient Quota - The account has insufficient
                          quota to perform this operation.


                          404: Not Found - The requested resource or interface
                          does not exist.


                          422: Validation Error - The request parameters failed
                          the validation check.


                          429: Request Restricted - The request frequency limit
                          for this resource has been exceeded.


                          433: Request Limit - The subkey usage exceeded the
                          limit.


                          455: Service Unavailable - The system is currently
                          under maintenance.


                          500: Server Error - An unexpected error occurred while
                          processing the request.


                          501: Generation Failed - The content generation task
                          failed.


                          505: Feature Disabled - The requested feature is
                          currently disabled.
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
                              The task ID can be used with the "Get Task
                              Details" endpoint to query the task status.
                            examples:
                              - dc1928bfcbc77cb6c85f3359a9c718b3
                        x-apidog-orders:
                          - taskId
                        x-apidog-ignore-properties: []
                    x-apidog-orders:
                      - 01M0SP96BSH6RB7VWTFJPG6FHH
                    required:
                      - data
                    x-apidog-refs:
                      01M0SP96BSH6RB7VWTFJPG6FHH:
                        $ref: '#/components/schemas/response%20not%20with%20recordId'
                    x-apidog-ignore-properties:
                      - code
                      - msg
                      - data
              example:
                code: 200
                msg: success
                data:
                  taskId: task_wan_1765180586443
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
                The system sends this callback when the `wan/3-0-video-prime`
                task succeeds or fails.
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
                            Unified callback status code: 200 for success and
                            501 for failure.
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
                              description: Unique identifier of the task.
                            model:
                              type: string
                              description: The model used for the task.
                              enum:
                                - wan/3-0-video-prime
                            state:
                              type: string
                              description: Final status of the task.
                              enum:
                                - success
                                - fail
                            param:
                              type: string
                              description: >-
                                A JSON string containing the parameters
                                submitted for the task.
                            resultJson:
                              type: string
                              nullable: true
                              description: >-
                                When the task succeeds, a JSON string containing
                                resultUrls; null when the task fails.
                            failCode:
                              type: string
                              nullable: true
                              description: >-
                                Null on success; the failure code when the task
                                fails.
                            failMsg:
                              type: string
                              nullable: true
                              description: >-
                                Null on success; the failure message when the
                                task fails.
                            costTime:
                              type: integer
                              format: int64
                              description: >-
                                Task processing duration. Provided in successful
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
                                Credits consumed by the task. Provided in
                                successful callbacks.
                    examples:
                      success:
                        summary: Task completed successfully
                        value:
                          code: 200
                          msg: Playground task completed successfully.
                          data:
                            taskId: bd8f4b1a52048d0f17a38b49591abfa1
                            model: wan/3-0-video-prime
                            state: success
                            param: >-
                              {"input":"{\"duration\":5,\"aspect_ratio\":\"adaptive\",\"audio\":true,\"prompt\":\"Under
                              the moonlight, a little cat is running on the
                              roof. In the distance, the neon lights are
                              flashing, giving a cinematic feel. The camera
                              movement is
                              smooth.\",\"resolution\":\"480P\",\"nsfw_checker\":false}","callBackUrl":"https://webhook.uutool.cn/09df5d64-a00b-4ecf-823f-b992378a1cf3","model":"wan/3-0-video-prime"}
                            resultJson: >-
                              {"resultUrls":["https://tempfile.aiquickdraw.com/wan30-video-prime-alibaba/1787567408129-b1fmz5um3co.mp4"]}
                            failCode: null
                            failMsg: null
                            costTime: 89
                            completeTime: 1787567409000
                            createTime: 1787567320000
                            updateTime: 1787567409000
                            creditsConsumed: 61
                      failure:
                        summary: Task failed
                        value:
                          code: 501
                          msg: Playground task failed.
                          data:
                            taskId: bd8f4b1a52048d0f17a38b49591abfa1
                            model: wan/3-0-video-prime
                            state: fail
                            param: >-
                              {"input":"{\"duration\":5,\"aspect_ratio\":\"adaptive\",\"audio\":true,\"prompt\":\"Under
                              the moonlight, a little cat is running on the
                              roof. In the distance, the neon lights are
                              flashing, giving a cinematic feel. The camera
                              movement is
                              smooth.\",\"resolution\":\"480P\",\"nsfw_checker\":false}","callBackUrl":"https://webhook.uutool.cn/09df5d64-a00b-4ecf-823f-b992378a1cf3","model":"wan/3-0-video-prime"}
                            failCode: GENERATION_FAILED
                            failMsg: The generation task failed.
              responses:
                '200':
                  description: The callback was received successfully.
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
      x-apidog-folder: docs/en/Market/Video Models/Wan
      x-apidog-status: released
      x-run-in-apidog: https://app.apidog.com/web/project/1184766/apis/api-42250676-run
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
