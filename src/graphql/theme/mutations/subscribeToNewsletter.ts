import { gql } from "@apollo/client";

/** Shop newsletter sign-up: the buyer types their own email in the footer form. */
export const SUBSCRIBE_TO_NEWSLETTER = gql`
  mutation SubscribeToNewsletter($email: String!) {
    subscribe(email: $email) {
      success
      message
    }
  }
`;
