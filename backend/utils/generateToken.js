import jwt from "jsonwebtoken";

export const DEFAULT_JWT_EXPIRES_IN = "1h";

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || DEFAULT_JWT_EXPIRES_IN,
  });
};

/** Decode the expiration timestamp (in ms) from a signed JWT. */
export const getTokenExpiry = (token) => {
  const decoded = jwt.decode(token);
  return decoded?.exp ? decoded.exp * 1000 : null;
};

export default generateToken;
