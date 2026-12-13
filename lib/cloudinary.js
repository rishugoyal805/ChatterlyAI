import { v2 as cloudinary } from "cloudinary";

const cloudName =
  process.env.CLOUDINARY_NAME ||
  process.env.cloudinary_name ||
  process.env.CLOUDINARY_CLOUD_NAME;
const apiKey =
  process.env.CLOUDINARY_API_KEY || process.env.cloudinary_api_key;
const apiSecret =
  process.env.CLOUDINARY_SECRET ||
  process.env.cloudinary_secret ||
  process.env.CLOUDINARY_API_SECRET;
const cloudinaryUrl =
  process.env.CLOUDINARY_URL || process.env.cloudinary_url;

if (cloudName && apiKey && apiSecret) {
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
  });
} else if (cloudinaryUrl) {
  cloudinary.config(cloudinaryUrl);
}

export default cloudinary;
