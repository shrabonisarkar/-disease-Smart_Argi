from fastapi import FastAPI, File, UploadFile
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
import tensorflow as tf
import numpy as np
import cv2
import os
from tensorflow.keras.preprocessing import image
from tensorflow.keras.applications.efficientnet import preprocess_input
from fastapi.middleware.cors import CORSMiddleware
app = FastAPI()
app.add_middleware(

    CORSMiddleware,

    allow_origins=["*"],

    allow_credentials=True,

    allow_methods=["*"],

    allow_headers=["*"]

)
os.makedirs("uploads", exist_ok=True)
os.makedirs("gradcam", exist_ok=True)
app.mount(
    "/gradcam",
    StaticFiles(directory="gradcam"),
    name="gradcam"
)


# ==========================================================
# LOAD MODEL
# ==========================================================

model = tf.keras.models.load_model(
    r"C:\Users\desha\OneDrive\Desktop\ML JUPYTER\my_new_efficient.keras"
)

# ==========================================================
# CLASS NAMES
# ==========================================================

class_names = [
    "Early_Blight",
    "Late_Blight",
    "Healthy"
]

IMAGE_SIZE = 224

# ==========================================================
# GET EFFICIENTNET BASE MODEL
# ==========================================================

base_model = model.get_layer("efficientnetb0")

# ==========================================================
# LAST CONV LAYER
# ==========================================================

LAST_CONV_LAYER = "top_conv"

last_conv_layer = base_model.get_layer(
    LAST_CONV_LAYER
)

# ==========================================================
# LAST CONV MODEL
# ==========================================================

last_conv_layer_model = tf.keras.Model(

    base_model.input,

    last_conv_layer.output
)

# ==========================================================
# CLASSIFIER MODEL
# ==========================================================

classifier_input = tf.keras.Input(
    shape=last_conv_layer.output.shape[1:]
)

x = classifier_input

# Remaining EfficientNet layers
for layer_name in [

    "top_bn",

    "top_activation"

]:

    x = base_model.get_layer(layer_name)(x)

# Your classifier head
x = model.layers[-4](x)

x = model.layers[-3](x)

x = model.layers[-2](x)

x = model.layers[-1](x)

classifier_model = tf.keras.Model(
    classifier_input,
    x
)

# ==========================================================
# HOME ROUTE
# ==========================================================

@app.get("/")
def home():

    return {
        "message": "EfficientNet Potato Disease Detection API Running"
    }

# ==========================================================
# PREDICT ROUTE
# ==========================================================

@app.post("/predict")
async def predict(file: UploadFile = File(...)):

    # ------------------------------------------------------
    # SAVE IMAGE
    # ------------------------------------------------------

    file_path = f"uploads/{file.filename}"

    with open(file_path, "wb") as f:

        f.write(await file.read())

    # ------------------------------------------------------
    # LOAD IMAGE
    # ------------------------------------------------------

    img = image.load_img(
        file_path,
        target_size=(224,224)
    )

    img_array = image.img_to_array(img)

    img_array = np.expand_dims(
        img_array,
        axis=0
    )

    # ------------------------------------------------------
    # EFFICIENTNET PREPROCESSING
    # ------------------------------------------------------

    img_array = preprocess_input(img_array)

    # ------------------------------------------------------
    # PREDICTION
    # ------------------------------------------------------

    predictions = model.predict(img_array)

    predicted_class = str(
        class_names[np.argmax(predictions[0])]
    )

    confidence = float(
        round(
            100 * np.max(predictions[0]),
            2
        )
    )

    # ------------------------------------------------------
    # EFFICIENTNET GRAD-CAM
    # ------------------------------------------------------

    with tf.GradientTape() as tape:

        last_conv_layer_output = last_conv_layer_model(
            img_array
        )

        tape.watch(last_conv_layer_output)

        preds = classifier_model(
            last_conv_layer_output
        )

        class_idx = tf.argmax(preds[0])

        loss = preds[:, class_idx]

    # ------------------------------------------------------
    # COMPUTE GRADIENTS
    # ------------------------------------------------------

    grads = tape.gradient(
        loss,
        last_conv_layer_output
    )

    # ------------------------------------------------------
    # GENERATE HEATMAP
    # ------------------------------------------------------

    pooled_grads = tf.reduce_mean(
        grads,
        axis=(0,1,2)
    )

    conv_outputs = last_conv_layer_output[0]

    heatmap = conv_outputs @ pooled_grads[..., tf.newaxis]

    heatmap = tf.squeeze(heatmap)

    heatmap = tf.maximum(heatmap, 0)

    heatmap = heatmap / (
        tf.math.reduce_max(heatmap) + 1e-8
    )

    heatmap = heatmap.numpy()

    # ------------------------------------------------------
    # OVERLAY HEATMAP
    # ------------------------------------------------------

    original = cv2.imread(file_path)

    original = cv2.resize(
        original,
        (224,224)
    )

    heatmap = cv2.resize(
        heatmap,
        (224,224)
    )

    heatmap = np.uint8(255 * heatmap)

    heatmap = cv2.applyColorMap(
        heatmap,
        cv2.COLORMAP_JET
    )

    superimposed_img = cv2.addWeighted(

        original,

        0.6,

        heatmap,

        0.4,

        0
    )

    # ------------------------------------------------------
    # SAVE GRADCAM IMAGE
    # ------------------------------------------------------

    gradcam_path = f"gradcam/{file.filename}"

    cv2.imwrite(
        gradcam_path,
        superimposed_img
    )

    # ------------------------------------------------------
    # RETURN RESULT
    # ------------------------------------------------------

    return JSONResponse({

        "prediction": predicted_class,

        "confidence": confidence,

        "gradcam_image":
        f"http://127.0.0.1:8000/{gradcam_path}"

    })