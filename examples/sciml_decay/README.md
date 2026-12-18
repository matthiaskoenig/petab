# Learning a decay rate

The substrate starts at concentration 2. The SBML model removes substrate at rate `k × S`. At every solver step the network uses the current concentration `S` to predict `k = weight × tanh(S) + bias`. This lets the decay slow down as the substrate runs out.

The 16 synthetic measurements follow the model with weight 0.65 and bias 0.12. The initial weights file uses 0.25 and 0.3. Fit both parameters and compare the predictions with the measurements. The observation model uses a fixed standard deviation of 0.03.

Download **Weights** from the best fit. To replay it, replace `weights.hdf5` in the downloaded problem with that file and reopen the folder.
