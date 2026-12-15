import { Box, Button, Heading, Link, Text, VStack } from '@chakra-ui/react';
import { useMutation } from '@apollo/client/react';
import { useAuth } from '../../context/Auth';
import { StartHelloWorldJobDocument } from '../../graphql/generated/graphql';

const TEMPORAL_UI_BASE_URL = 'http://localhost:8233';

export default function HomePage() {
  const { user } = useAuth();
  const [startHelloWorldJob, { data, loading, error }] = useMutation(
    StartHelloWorldJobDocument
  );

  const startedJob = data?.startHelloWorldJob;

  const handleStartHelloWorld = (): void => {
    void startHelloWorldJob({
      variables: { name: user?.name || undefined },
    });
  };

  return (
    <Box p={8}>
      <VStack align="start" gap={4}>
        <Heading>Welcome to Home-Web!</Heading>
        <Text>You are logged in as: {user?.email}</Text>

        <Button
          colorPalette="blue"
          loading={loading}
          loadingText="Starting job..."
          onClick={handleStartHelloWorld}
        >
          Run Hello World Job
        </Button>

        {startedJob && (
          <Box
            p={4}
            borderWidth="1px"
            borderRadius="md"
            borderColor="green.500"
          >
            <Text fontWeight="semibold">
              Started workflow: {startedJob.workflowId}
            </Text>
            <Text fontSize="sm" color="fg.muted">
              Run ID: {startedJob.runId}
            </Text>
            <Link
              href={`${TEMPORAL_UI_BASE_URL}/namespaces/default/workflows/${startedJob.workflowId}/${startedJob.runId}`}
              target="_blank"
              rel="noreferrer"
              colorPalette="blue"
              fontSize="sm"
            >
              View in Temporal UI
            </Link>
          </Box>
        )}

        {error && (
          <Box p={4} borderWidth="1px" borderRadius="md" borderColor="red.500">
            <Text color="red.500" fontSize="sm">
              Failed to start job: {error.message}
            </Text>
          </Box>
        )}
      </VStack>
    </Box>
  );
}
