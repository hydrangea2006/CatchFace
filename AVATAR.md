# avatar.vrm 动作清单

头部网格的 92 项包括 52 个 ARKit 通道、39 个角色专用形变和一个空分隔符。眼罩另有两个形变，耳机有一个。VRM 中还定义了 84 个表情组（含空的 Neutral），这些组复用网格形变。骨骼共 54 根。

在线驱动使用 ARKit 通道。当前模型推理不提供 tongueOut，吐舌、流泪、汗滴、旋涡眼和配件隐藏等特殊效果需要另外触发。躯干随头部轻微倾斜，四肢没有独立追踪。

正视摄像头后切换到「在线驱动」。左右移动、升降和靠近镜头可改变角色位置。换坐姿时点「头部回中」，下一帧作为新基准。前后距离是单目估计值。

## 网格形变

### eyepatch_geo.baked 

- `eyepatch.cheek_puff_Eyepatch`、`eyepatch.accessory_hideEyepatch`

### head_geo.baked 

- `browInnerUp`、`browDownLeft`、`browDownRight`、`browOuterUpLeft`、`browOuterUpRight`
- `eyeLookUpLeft`、`eyeLookUpRight`、`eyeLookDownLeft`、`eyeLookDownRight`、`eyeLookInLeft`、`eyeLookInRight`、`eyeLookOutLeft`、`eyeLookOutRight`、`eyeBlinkLeft`、`eyeBlinkRight`、`eyeSquintLeft`、`eyeSquintRight`、`eyeWideLeft`、`eyeWideRight`
- `cheekPuff`、`cheekSquintLeft`、`cheekSquintRight`
- `noseSneerLeft`、`noseSneerRight`
- `jawOpen`、`jawForward`、`jawLeft`、`jawRight`
- `mouthFunnel`、`mouthPucker`、`mouthLeft`、`mouthRight`、`mouthRollUpper`、`mouthRollLower`、`mouthShrugUpper`、`mouthShrugLower`、`mouthClose`、`mouthSmileLeft`、`mouthSmileRight`、`mouthFrownLeft`、`mouthFrownRight`、`mouthDimpleLeft`、`mouthDimpleRight`、`mouthUpperUpLeft`、`mouthUpperUpRight`、`mouthLowerDownLeft`、`mouthLowerDownRight`、`mouthPressLeft`、`mouthPressRight`、`mouthStretchLeft`、`mouthStretchRight`
- `tongueOut`
- `facial1.eye_kakusei`、`facial1.eye_guruguru`、`facial1.kuma_display`、`facial1.eye_lookRight`、`facial1.eye_lookLeft`、`facial1.eye_lookAtCamera`、`facial1.eye_surprise`、`facial1.eye_shiitake`、`facial1.eye_smile_R`、`facial1.eye_smile_L`、`facial1.eye_kazari_R`、`facial1.eye_kazari_L`、`facial1.eye_blink_R`、`facial1.eye_blink_L`、`facial1.eye_tears_R`、`facial1.eye_tears_L`、`facial1.eye_jito_R`、`facial1.eye_jito_L`、`facial1.eye_angry_R`、`facial1.eye_angry_L`、`facial1.cheek_puff`、`facial1.brow_sad_R`、`facial1.brow_sad_L`、`facial1.brow_down_R`、`facial1.brow_down_L`、`facial1.brow_angry_R`、`facial1.brow_angry_L`、`facial1.eye_lookUp`、`facial1.eye_lookDown`、`facial1.mouth_A`、`facial1.mouth_I`、`facial1.mouth_U`、`facial1.mouth_E`、`facial1.mouth_O`、`facial1.mouth_angry`、`facial1.mouth_neko`、`facial1.mouth_hideTooth`、`facial1.mouth_pero`、`facial1.face_ase`

### headphone_geo.baked 

- `headphone.accessory_hideHeadPhone`

## 表情组

Neutral、A、I、U、E、O、Blink、Joy、Angry、Sorrow、Fun、LookUp、LookDown、LookLeft、LookRight、Blink_L、Blink_R、LookAtCamera、Kakusei、Pero、GuruGuru、Ase、Surprised、Kazari、Puku、Aseri、Tired、Jitome、Wink_L、Wink_R、Item_HideEyePatch、Item_HideHeadphone、BrowDownLeft、BrowDownRight、BrowInnerUp、BrowOuterUpLeft、BrowOuterUpRight、CheekPuff、CheekSquintLeft、CheekSquintRight、EyeBlinkLeft、EyeBlinkRight、EyeLookDownLeft、EyeLookDownRight、EyeLookInLeft、EyeLookInRight、EyeLookOutLeft、EyeLookOutRight、EyeLookUpLeft、EyeLookUpRight、EyeSquintLeft、EyeSquintRight、EyeWideLeft、EyeWideRight、JawForward、JawLeft、JawOpen、JawRight、MouthClose、MouthDimpleLeft、MouthDimpleRight、MouthFrownLeft、MouthFrownRight、MouthFunnel、MouthLeft、MouthLowerDownLeft、MouthLowerDownRight、MouthPressLeft、MouthPressRight、MouthPucker、MouthRight、MouthRollLower、MouthRollUpper、MouthShrugLower、MouthShrugUpper、MouthSmileLeft、MouthSmileRight、MouthStretchLeft、MouthStretchRight、MouthUpperUpLeft、MouthUpperUpRight、NoseSneerLeft、NoseSneerRight、TongueOut

## 人形骨骼

hips、spine、chest、upperChest、neck、head、leftEye、rightEye、leftUpperLeg、leftLowerLeg、leftFoot、leftToes、rightUpperLeg、rightLowerLeg、rightFoot、rightToes、leftShoulder、leftUpperArm、leftLowerArm、leftHand、rightShoulder、rightUpperArm、rightLowerArm、rightHand、leftThumbProximal、leftThumbIntermediate、leftThumbDistal、leftIndexProximal、leftIndexIntermediate、leftIndexDistal、leftMiddleProximal、leftMiddleIntermediate、leftMiddleDistal、leftRingProximal、leftRingIntermediate、leftRingDistal、leftLittleProximal、leftLittleIntermediate、leftLittleDistal、rightThumbProximal、rightThumbIntermediate、rightThumbDistal、rightIndexProximal、rightIndexIntermediate、rightIndexDistal、rightMiddleProximal、rightMiddleIntermediate、rightMiddleDistal、rightRingProximal、rightRingIntermediate、rightRingDistal、rightLittleProximal、rightLittleIntermediate、rightLittleDistal

