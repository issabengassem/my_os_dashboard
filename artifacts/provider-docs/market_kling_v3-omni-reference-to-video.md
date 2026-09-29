# Kling 3.0 Omni Reference To Video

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
      summary: Kling 3.0 Omni Reference To Video
      deprecated: false
      description: >-
        ## Query Task Status


        After submitting a task, you can check the task progress and retrieve
        generation results via the unified query endpoint:


        <Card title="Get Task Details" icon="lucide-search"
        href="/market/common/get-task-detail">
          Learn how to query task status and obtain generation results
        </Card>


        ::: tip[]

        For production use, we recommend using the `callBackUrl` parameter to
        receive automatic notifications when generation completes, rather than
        polling the status endpoint.

        :::


        ## Related Resources


        <CardGroup cols={2}>
          <Card title="Market Overview" icon="lucide-store" href="/market/quickstart">
            Browse all available models
          </Card>
          <Card title="Common API" icon="lucide-cog" href="/common-api/get-account-credits">
            Check account credits and usage status
          </Card>
        </CardGroup>
      operationId: kling-3.0-omni-reference-to-video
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
                  enum:
                    - kling-3.0-omni/reference-to-video
                  default: kling-3.0-omni/reference-to-video
                  description: >-
                    The name of the model used to generate the task. This field
                    is required.


                    - This endpoint requires the
                    `kling-3.0-omni/reference-to-video` model
                  examples:
                    - kling-3.0-omni/reference-to-video
                callBackUrl:
                  type: string
                  format: uri
                  description: >-
                    The callback URL that receives a notification when the
                    generation task is complete. This configuration is optional
                    but recommended for production environments.
                  examples:
                    - https://your-domain.com/api/callback
                input:
                  description: Input parameters for the generation task
                  oneOf:
                    - title: No Video Input
                      type: object
                      required:
                        - prompt
                        - image_urls
                      properties:
                        prompt:
                          type: string
                          minLength: 1
                          maxLength: 3072
                          description: >-
                            Video description. It must not be empty after
                            leading and trailing whitespace is removed. Maximum
                            length: 3,072 characters.
                          examples:
                            - >-
                              Generate a video of the character walking along a
                              city street, using the character appearance in the
                              reference images.
                        image_urls:
                          type: array
                          description: >-
                            Array of reference image URLs. The maximum number of
                            images depends on the number and types of reference
                            subjects. When there is no reference video and only
                            multi-image subjects are used, the combined number
                            of reference images and multi-image subjects must
                            not exceed 7. When there is no reference video and
                            both video character and multi-image subjects are
                            used, the combined number of reference images and
                            multi-image subjects must not exceed 4. HTTP, HTTPS,
                            and OSS URLs are supported. Images must be in JPG,
                            JPEG, or PNG format; each file must not exceed 50
                            MB; both width and height must be at least 300 px;
                            and the aspect ratio must be between 0.4 and 2.5.
                          maxItems: 7
                          items:
                            type: string
                            format: uri
                            pattern: ^(https?|oss)://
                          examples:
                            - - https://example.com/reference-image.jpg
                        duration:
                          type: integer
                          description: >-
                            Total video duration in seconds. Optional; the
                            default is 5 seconds. Supports integer values from 3
                            to 15.
                          enum:
                            - 3
                            - 4
                            - 5
                            - 6
                            - 7
                            - 8
                            - 9
                            - 10
                            - 11
                            - 12
                            - 13
                            - 14
                            - 15
                          default: 5
                          minimum: 3
                          maximum: 15
                          examples:
                            - 5
                        resolution:
                          type: string
                          description: >-
                            Video resolution. `720p` outputs a 720p video,
                            `1080p` outputs a 1080p video, and `4k` outputs a 4K
                            video.
                          enum:
                            - 720p
                            - 1080p
                            - 4k
                          default: 720p
                          examples:
                            - 720p
                        aspect_ratio:
                          type: string
                          description: >-
                            When no video is provided, `16:9`, `9:16`, and `1:1`
                            are supported.
                          enum:
                            - '16:9'
                            - '9:16'
                            - '1:1'
                          default: '16:9'
                          examples:
                            - '16:9'
                        audio:
                          type: boolean
                          description: >-
                            Whether to enable audio. When no video is provided,
                            both `true` and `false` are supported.
                          examples:
                            - true
                        customize_multi_shots:
                          type: boolean
                          description: >-
                            Whether to enable multiple shots. Both `true` and
                            `false` are supported.
                          examples:
                            - true
                        prefer_multi_shots:
                          type: boolean
                          description: >-
                            Whether to enable intelligent shot planning. This
                            field is mutually exclusive with
                            `customize_multi_shots`.
                          examples:
                            - true
                        multi_prompt:
                          type: array
                          description: >-
                            List of custom shots. When
                            `customize_multi_shots=true`, this field is
                            required, must not be empty, and may contain up to 6
                            shots. When `customize_multi_shots=false`, it must
                            be an empty array or omitted.
                          minItems: 1
                          maxItems: 6
                          items:
                            type: object
                            required:
                              - prompt
                              - duration
                            properties:
                              prompt:
                                type: string
                                minLength: 1
                                maxLength: 512
                                description: >-
                                  Video description for the current shot.
                                  Maximum length: 512 characters.
                              duration:
                                type: integer
                                minimum: 1
                                maximum: 15
                                description: Duration of the current shot in seconds.
                            x-apidog-orders:
                              - prompt
                              - duration
                            x-apidog-ignore-properties: []
                        elements:
                          type: array
                          description: >-
                            List of one-time subject assets. The default is an
                            empty array. The number of subjects is jointly
                            limited by the reference images, reference video,
                            and subject types. When there is no reference video
                            and only multi-image subjects are used, the combined
                            number of reference images and multi-image subjects
                            must not exceed 7. When there is no reference video
                            and only video character subjects are used, the
                            number of video character subjects must not exceed
                            3. When there is no reference video and both video
                            character and multi-image subjects are used, the
                            number of video character subjects must not exceed
                            3, and the combined number of reference images and
                            multi-image subjects must not exceed 4.
                          default: []
                          items:
                            type: object
                            required:
                              - name
                              - description
                              - element_input_urls
                            properties:
                              name:
                                type: string
                                description: >-
                                  Subject name. It must be unique within the
                                  same request and can be referenced in the
                                  prompt using `@name`.
                                examples:
                                  - element_dog
                              description:
                                type: string
                                description: Subject description.
                                examples:
                                  - A happy golden retriever
                              element_input_urls:
                                type: array
                                description: >-
                                  URLs of the subject image or video assets.
                                  Provide 1 to 4 URLs.
                                minItems: 1
                                maxItems: 4
                                items:
                                  type: string
                                  format: uri
                                  pattern: ^(https?|oss)://
                              element_input_audio_urls:
                                type: array
                                description: >-
                                  Optional list of subject reference audio URLs.
                                  If the duration can be determined, it must be
                                  between 5 and 30 seconds.
                                default: []
                                items:
                                  type: string
                                  format: uri
                                  pattern: ^(https?|oss)://
                              start_time:
                                type: integer
                                description: >-
                                  Start time for trimming the video character
                                  subject, in milliseconds. The default is 0.
                                default: 0
                              end_time:
                                type: integer
                                description: >-
                                  End time for trimming the video character
                                  subject, in milliseconds. The default is
                                  8,000.
                                default: 8000
                            x-apidog-orders:
                              - name
                              - description
                              - element_input_urls
                              - element_input_audio_urls
                              - start_time
                              - end_time
                            x-apidog-ignore-properties: []
                      allOf:
                        - type: string
                        - type: string
                      additionalProperties: false
                      x-apidog-orders:
                        - prompt
                        - image_urls
                        - duration
                        - resolution
                        - aspect_ratio
                        - audio
                        - customize_multi_shots
                        - prefer_multi_shots
                        - multi_prompt
                        - elements
                      x-apidog-ignore-properties: []
                    - title: Video Input Only
                      type: object
                      required:
                        - prompt
                        - video_urls
                        - aspect_ratio
                        - audio
                      properties:
                        prompt:
                          type: string
                          minLength: 1
                          maxLength: 3072
                          description: >-
                            Video description. It must not be empty after
                            leading and trailing whitespace is removed. Maximum
                            length: 3,072 characters.
                          examples:
                            - >-
                              Generate natural, smooth shot transitions based on
                              the input video.
                        video_urls:
                          type: array
                          description: >-
                            Array of video URLs. Exactly 1 video is required.
                            HTTP, HTTPS, and OSS URLs are supported. Videos must
                            be in MP4 or MOV format; each file must not exceed
                            200 MB; duration must be between 3 and 15.5 seconds;
                            width and height must each be between 700 and 4,553
                            px; total pixels must not exceed 8,294,400; the
                            aspect ratio must be between 0.4 and 2; and the
                            frame rate must be between 24 and 60 fps.
                          minItems: 1
                          maxItems: 1
                          items:
                            type: string
                            format: uri
                            pattern: ^(https?|oss)://
                          examples:
                            - - https://example.com/reference-video.mp4
                        resolution:
                          type: string
                          description: >-
                            Video resolution. `720p` outputs a 720p video,
                            `1080p` outputs a 1080p video, and `4k` outputs a 4K
                            video.
                          enum:
                            - 720p
                            - 1080p
                            - 4k
                          default: 720p
                          examples:
                            - 720p
                        aspect_ratio:
                          type: string
                          description: Only `auto` can be used with video-only input.
                          enum:
                            - auto
                          default: auto
                          examples:
                            - auto
                        audio:
                          type: boolean
                          description: >-
                            Whether to enable audio. This must be `false` with
                            video-only input.
                          const: false
                          examples:
                            - false
                        elements:
                          type: array
                          items:
                            type: object
                            required:
                              - name
                              - description
                              - element_input_urls
                            properties:
                              name:
                                type: string
                                description: >-
                                  Subject name. It must be unique within the
                                  same request and can be referenced in the
                                  prompt using `@name`.
                                examples:
                                  - element_dog
                              description:
                                type: string
                                description: Subject description.
                                examples:
                                  - A happy golden retriever
                              element_input_urls:
                                type: array
                                description: >-
                                  URLs of the subject image or video assets.
                                  Provide 1 to 4 URLs.
                                minItems: 1
                                maxItems: 4
                                items:
                                  type: string
                                  format: uri
                                  pattern: ^(https?|oss)://
                              element_input_audio_urls:
                                type: array
                                description: >-
                                  Optional list of subject reference audio URLs.
                                  If the duration can be determined, it must be
                                  between 5 and 30 seconds.
                                default: []
                                items:
                                  type: string
                                  format: uri
                                  pattern: ^(https?|oss)://
                              start_time:
                                type: integer
                                description: >-
                                  Start time for trimming the video character
                                  subject, in milliseconds. The default is 0.
                                default: 0
                              end_time:
                                type: integer
                                description: >-
                                  End time for trimming the video character
                                  subject, in milliseconds. The default is
                                  8,000.
                                default: 8000
                            x-apidog-orders:
                              - name
                              - description
                              - element_input_urls
                              - element_input_audio_urls
                              - start_time
                              - end_time
                            x-apidog-ignore-properties: []
                          description: >-
                            List of one-time subject assets. The number of
                            subjects is jointly limited by the reference images,
                            reference video, and subject types.

                            - When a reference video and only multi-image
                            subjects are used, the combined number of reference
                            images and multi-image subjects must not exceed 4.

                            - When a reference video and only video character
                            subjects are used, the number of video character
                            subjects must not exceed 1.

                            - When a reference video is provided, video
                            character subjects cannot be used together with
                            multi-image subjects or reference images.
                          default: []
                      additionalProperties: false
                      x-apidog-orders:
                        - prompt
                        - video_urls
                        - resolution
                        - aspect_ratio
                        - audio
                        - elements
                      x-apidog-ignore-properties: []
                    - type: object
                      properties:
                        prompt:
                          type: string
                          minLength: 1
                          maxLength: 3072
                          description: >-
                            Video description. It must not be empty after
                            leading and trailing whitespace is removed. Maximum
                            length: 3,072 characters.
                          examples:
                            - >-
                              Generate a video of the character walking along a
                              city street, using the character shown in the
                              reference video and images.
                        image_urls:
                          type: array
                          description: >-
                            Array of reference image URLs. The maximum number of
                            images depends on the number and types of reference
                            subjects.
                                When only multi-image subjects are used, the combined number of reference images and multi-image subjects must not exceed 4.
                                Video character subjects cannot be used together with multi-image subjects or reference images.
                            HTTP, HTTPS, and OSS URLs are supported. Images must
                            be in JPG, JPEG, or PNG format; each file must not
                            exceed 50 MB; both width and height must be at least
                            300 px; and the aspect ratio must be between 0.4 and
                            2.5.
                          maxItems: 4
                          items:
                            type: string
                            format: uri
                            pattern: ^(https?|oss)://
                          examples:
                            - - https://example.com/reference-image.jpg
                        video_urls:
                          type: array
                          description: >-
                            Array of video URLs. Exactly 1 video is required.
                            HTTP, HTTPS, and OSS URLs are supported. Videos must
                            be in MP4 or MOV format; each file must not exceed
                            200 MB; duration must be between 3 and 15.5 seconds;
                            width and height must each be between 700 and 4,553
                            px; total pixels must not exceed 8,294,400; the
                            aspect ratio must be between 0.4 and 2; and the
                            frame rate must be between 24 and 60 fps.
                          minItems: 1
                          maxItems: 1
                          items:
                            type: string
                            format: uri
                            pattern: ^(https?|oss)://
                          examples:
                            - - https://example.com/reference-video.mp4
                        duration:
                          type: integer
                          description: >-
                            Total video duration in seconds. Optional; the
                            default is 5 seconds. Supports integer values from 3
                            to 15.
                          enum:
                            - 3
                            - 4
                            - 5
                            - 6
                            - 7
                            - 8
                            - 9
                            - 10
                            - 11
                            - 12
                            - 13
                            - 14
                            - 15
                          default: 5
                          minimum: 3
                          maximum: 15
                          examples:
                            - 5
                        resolution:
                          type: string
                          description: >-
                            Video resolution. `720p` outputs a 720p video,
                            `1080p` outputs a 1080p video, and `4k` outputs a 4K
                            video.
                          enum:
                            - 720p
                            - 1080p
                            - 4k
                          default: 720p
                          examples:
                            - 720p
                        aspect_ratio:
                          type: string
                          description: Video aspect ratio.
                          enum:
                            - '16:9'
                            - '9:16'
                            - '1:1'
                          default: '16:9'
                          x-apidog-enum:
                            - value: '16:9'
                              name: '16:9'
                              description: ''
                            - value: '9:16'
                              name: '9:16'
                              description: ''
                            - value: '1:1'
                              name: '1:1'
                              description: ''
                          examples:
                            - '16:9'
                        audio:
                          type: boolean
                          description: >-
                            Whether to enable audio. This must be `false` when a
                            reference video is provided.
                          const: false
                          examples:
                            - false
                        elements:
                          type: array
                          items:
                            type: object
                            required:
                              - name
                              - description
                              - element_input_urls
                            properties:
                              name:
                                type: string
                                description: >-
                                  Subject name. It must be unique within the
                                  same request and can be referenced in the
                                  prompt using `@name`.
                                examples:
                                  - element_dog
                              description:
                                type: string
                                description: Subject description.
                                examples:
                                  - A happy golden retriever
                              element_input_urls:
                                type: array
                                description: >-
                                  URLs of the subject image or video assets.
                                  Provide 1 to 4 URLs.
                                minItems: 1
                                maxItems: 4
                                items:
                                  type: string
                                  format: uri
                                  pattern: ^(https?|oss)://
                              element_input_audio_urls:
                                type: array
                                description: >-
                                  Optional list of subject reference audio URLs.
                                  If the duration can be determined, it must be
                                  between 5 and 30 seconds.
                                default: []
                                items:
                                  type: string
                                  format: uri
                                  pattern: ^(https?|oss)://
                              start_time:
                                type: integer
                                description: >-
                                  Start time for trimming the video character
                                  subject, in milliseconds. The default is 0.
                                default: 0
                              end_time:
                                type: integer
                                description: >-
                                  End time for trimming the video character
                                  subject, in milliseconds. The default is
                                  8,000.
                                default: 8000
                            x-apidog-orders:
                              - name
                              - description
                              - element_input_urls
                              - element_input_audio_urls
                              - start_time
                              - end_time
                            x-apidog-ignore-properties: []
                          description: >-
                            List of one-time subject assets. When a reference
                            video and only multi-image subjects are used, the
                            combined number of reference images and multi-image
                            subjects must not exceed 4. When a reference video
                            and only video character subjects are used, the
                            number of video character subjects must not exceed
                            1. When a reference video is provided, video
                            character subjects cannot be used together with
                            multi-image subjects or reference images.

                            Note: This field is unavailable when video input is
                            provided and `customize_multi_shots=false` (it must
                            be an empty array or omitted).
                          default: []
                      x-apidog-orders:
                        - prompt
                        - image_urls
                        - video_urls
                        - duration
                        - resolution
                        - aspect_ratio
                        - audio
                        - elements
                      title: Video with Images
                      required:
                        - prompt
                        - image_urls
                        - video_urls
                        - audio
                      allOf:
                        - type: string
                        - type: string
                      additionalProperties: false
                      x-apidog-ignore-properties: []
              x-apidog-orders:
                - model
                - callBackUrl
                - input
              examples:
                - model: kling-3.0-omni/reference-to-video
                  callBackUrl: https://your-domain.com/api/callback
                  input:
                    prompt: >-
                      Generate a video of the character walking along a city
                      street, using the character appearance in the reference
                      images.
                    image_urls:
                      - https://example.com/character-reference.png
                    customize_multi_shots: true
                    multi_prompt:
                      - prompt: A wide shot of the character walking through the city.
                        duration: 2
                      - prompt: A close-up of the character looking toward the camera.
                        duration: 3
                    audio: true
                    resolution: 720p
                    aspect_ratio: '16:9'
                    duration: 5
                    elements: []
                - model: kling-3.0-omni/reference-to-video
                  callBackUrl: https://your-domain.com/api/callback
                  input:
                    prompt: Generate a natural, smooth video based on the input video.
                    video_urls:
                      - https://example.com/reference-video.mp4
                    customize_multi_shots: false
                    audio: false
                    resolution: 720p
                    aspect_ratio: auto
                - model: kling-3.0-omni/reference-to-video
                  callBackUrl: https://your-domain.com/api/callback
                  input:
                    prompt: >-
                      Generate a video of the character walking along a city
                      street, using the character shown in the reference video
                      and images.
                    image_urls:
                      - https://example.com/reference-image.jpg
                    video_urls:
                      - https://example.com/reference-video.mp4
                    customize_multi_shots: true
                    multi_prompt:
                      - prompt: A wide shot of the character walking through the city.
                        duration: 2
                      - prompt: A close-up of the character looking toward the camera.
                        duration: 3
                    audio: false
                    resolution: 1080p
                    aspect_ratio: '16:9'
                    duration: 5
              x-apidog-ignore-properties: []
            examples: {}
      responses:
        '200':
          description: Request Successful
          content:
            application/json:
              schema:
                allOf:
                  - $ref: '#/components/schemas/response%20not%20with%20recordId'
              example:
                code: 200
                msg: success
                data:
                  taskId: task_kling-2.6_1765182425861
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
                `kling-2.6/text-to-video` task succeeds or fails.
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
                                - kling-2.6/text-to-video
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
                            model: kling-2.6/text-to-video
                            state: success
                            param: >-
                              {"input":"{\"prompt\":\"Scene: A fashion
                              live-streaming sales setting, with clothes hanging
                              on racks and the host's figure reflected in a
                              ful...\",\"sound\":false,\"aspect_ratio\":\"1:1\",\"duration\":\"5\"}","callBackUrl":"https://example.com/callback","model":"kling-2.6/text-to-video"}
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
                            model: kling-2.6/text-to-video
                            state: fail
                            param: >-
                              {"input":"{\"prompt\":\"Scene: A fashion
                              live-streaming sales setting, with clothes hanging
                              on racks and the host's figure reflected in a
                              ful...\",\"sound\":false,\"aspect_ratio\":\"1:1\",\"duration\":\"5\"}","callBackUrl":"https://example.com/callback","model":"kling-2.6/text-to-video"}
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
      x-run-in-apidog: https://app.apidog.com/web/project/1184766/apis/api-41795700-run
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
